import { setTimeout as delay } from "node:timers/promises";
import type { Approach } from "../approaches/replay-runtime.ts";
import {
  changedTables,
  fingerprintRows,
  waitForApplicationSessionsToEnd,
} from "../database/observations.ts";
import type { PostgresServer } from "../database/postgres-server.ts";
import type { PrismaClient } from "../service/client.ts";
import { shortReason, type Observation, type Scenario } from "../scenarios/scenario.ts";

export type Verdict = "PASS" | "FAIL" | "RESIDUE" | "PERSISTED";

export interface Cell {
  readonly scenario: Scenario;
  readonly approach: Approach["id"];
  readonly verdict: Verdict;
  readonly detail: string;
}

const scenarioPoolSize = 12;
const stepLimitMs = 30_000;

async function withinLimit<Value>(work: Promise<Value>, step: string): Promise<Value> {
  const timer = new AbortController();
  const expired = delay(stepLimitMs, undefined, { signal: timer.signal }).then(() => {
    throw new Error(`${step} did not finish within ${String(stepLimitMs)} ms`);
  });
  try {
    return await Promise.race([work, expired]);
  } finally {
    timer.abort();
  }
}

function judge(observation: Observation, persisted: readonly string[]): [Verdict, string] {
  if (persisted.length > 0) {
    return ["PERSISTED", `rows changed in ${persisted.join(", ")}; ${observation.detail}`];
  }
  if (observation.residue === true) {
    return ["RESIDUE", observation.detail];
  }
  return [observation.ok ? "PASS" : "FAIL", observation.detail];
}

export async function runScenario(
  server: PostgresServer,
  approach: Approach,
  scenario: Scenario,
): Promise<Cell> {
  const database = await server.createDatabase(approach.databaseFlavor);
  const before = await fingerprintRows(database);
  const runtime = await approach.open(database, scenarioPoolSize);
  const extraClients: PrismaClient[] = [];
  const context = {
    approach,
    runtime,
    database,
    disconnectAfterwards(client: PrismaClient) {
      extraClients.push(client);
      return client;
    },
  };
  const observation = await withinLimit(scenario.run(context), "the scenario").catch(
    (error: unknown) => ({ ok: false, detail: shortReason(error) }),
  );
  await Promise.all(extraClients.map((client) => client.$disconnect()));
  await withinLimit(runtime.close(), "closing the runtime");
  await waitForApplicationSessionsToEnd(database);
  const persisted = changedTables(before, await fingerprintRows(database));
  const [verdict, detail] = judge(observation, persisted);
  return { scenario, approach: approach.id, verdict, detail };
}
