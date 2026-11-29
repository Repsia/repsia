import { setTimeout as delay } from "node:timers/promises";
import type { Approach, ReplayRuntime } from "../approaches/replay-runtime.ts";
import {
  changedTables,
  describeCounts,
  fingerprintRows,
  sequenceValue,
  waitForApplicationSessionsToEnd,
} from "../database/observations.ts";
import type { PostgresServer } from "../database/postgres-server.ts";
import { readOrderOutcome } from "../service/outcome-reader.ts";
import {
  confirmOrder,
  createCustomersInBatch,
  createOrder,
  renameCustomerRaw,
} from "../service/write-paths.ts";

export type Workload = "independent rows" | "one hot row";

export interface LoadResult {
  readonly approach: Approach["id"];
  readonly workload: Workload;
  readonly poolSize: number;
  readonly correct: number;
  readonly requests: number;
  readonly wallMs: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly persisted: readonly string[];
  readonly countsBefore: string;
  readonly countsAfter: string;
  readonly sequenceValuesConsumed: number;
}

const requestCount = 100;
const simulatedUpstreamMs = 20;
const everyNthRequestThrows = 4;
const deliberateFailure = new Error("synthetic handler failure");

async function writeIndependentRows(runtime: ReplayRuntime, index: number): Promise<boolean> {
  const { client } = runtime;
  const reference = `SYN-LOAD-${String(index)}`;
  await createOrder(client, reference);
  await delay(simulatedUpstreamMs);
  await confirmOrder(client, reference);
  await createCustomersInBatch(client, [`${reference}-a`, `${reference}-b`]);
  await renameCustomerRaw(client, `${reference}-a`, `${reference}-renamed`);
  const outcome = await readOrderOutcome(client, reference);
  return (
    outcome?.status === "confirmed" &&
    outcome.lines.length === 2 &&
    outcome.auditTrail.length === 2 &&
    outcome.customer.name === `synthetic-customer-${reference}`
  );
}

async function writeHotRow(runtime: ReplayRuntime, index: number): Promise<boolean> {
  const status = `synthetic-${String(index)}`;
  await runtime.client.order.update({ where: { reference: "SYN-SEED" }, data: { status } });
  await delay(simulatedUpstreamMs);
  const outcome = await readOrderOutcome(runtime.client, "SYN-SEED");
  return outcome?.status === status;
}

const workloads = { "independent rows": writeIndependentRows, "one hot row": writeHotRow };

async function replayOne(runtime: ReplayRuntime, workload: Workload, index: number) {
  const throws = index % everyNthRequestThrows === 0;
  const started = performance.now();
  const run = await runtime.replay(
    async () => {
      const sawOwnWrites = await workloads[workload](runtime, index);
      if (throws && sawOwnWrites) throw deliberateFailure;
      return sawOwnWrites;
    },
    { deadlineMs: 60_000 },
  );
  const correct = throws
    ? run.status === "failed" && run.error === deliberateFailure
    : run.status === "completed" && run.value;
  return { correct, elapsed: performance.now() - started };
}

function percentile(sorted: readonly number[], share: number): number {
  return Math.round(sorted[Math.ceil(sorted.length * share) - 1] ?? 0);
}

export async function runLoad(
  server: PostgresServer,
  approach: Approach,
  workload: Workload,
  poolSize: number,
): Promise<LoadResult> {
  const database = await server.createDatabase(approach.databaseFlavor);
  const before = await fingerprintRows(database);
  const sequenceBefore = await sequenceValue(database, "order_lines_id_seq");
  const runtime = await approach.open(database, poolSize);
  const started = performance.now();
  const results = await Promise.all(
    Array.from({ length: requestCount }, (_, index) => replayOne(runtime, workload, index)),
  );
  const wallMs = Math.round(performance.now() - started);
  await runtime.close();
  await waitForApplicationSessionsToEnd(database);
  const after = await fingerprintRows(database);
  const durations = results.map((result) => result.elapsed).sort((a, b) => a - b);
  return {
    approach: approach.id,
    workload,
    poolSize,
    correct: results.filter((result) => result.correct).length,
    requests: requestCount,
    wallMs,
    p50Ms: percentile(durations, 0.5),
    p95Ms: percentile(durations, 0.95),
    persisted: changedTables(before, after),
    countsBefore: describeCounts(before),
    countsAfter: describeCounts(after),
    sequenceValuesConsumed: (await sequenceValue(database, "order_lines_id_seq")) - sequenceBefore,
  };
}
