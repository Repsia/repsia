import { setTimeout as delay } from "node:timers/promises";
import type { Approach, ReplayLimits, ReplayRuntime } from "../approaches/replay-runtime.ts";
import type { ScenarioDatabase } from "../database/postgres-server.ts";
import type { PrismaClient } from "../service/client.ts";

export interface ScenarioContext {
  readonly approach: Approach;
  readonly runtime: ReplayRuntime;
  readonly database: ScenarioDatabase;
  disconnectAfterwards(client: PrismaClient): PrismaClient;
}

export interface Observation {
  readonly ok: boolean;
  readonly detail: string;
  readonly residue?: boolean;
}

export interface Scenario {
  readonly id: string;
  readonly title: string;
  readonly onlyFor?: readonly Approach["id"][];
  readonly knownGapOfRecommended?: boolean;
  readonly knownResidualWrite?: boolean;
  run(context: ScenarioContext): Promise<Observation>;
}

export function observed(ok: boolean, detail: string): Observation {
  return { ok, detail };
}

export async function attempt(work: () => PromiseLike<unknown>): Promise<"accepted" | "rejected"> {
  try {
    await work();
    return "accepted";
  } catch {
    return "rejected";
  }
}

export function shortReason(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const lines = message
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return (lines.at(-1) ?? "unknown error").slice(0, 140);
}

export async function inRequest<Value>(
  context: ScenarioContext,
  handle: () => Promise<Value>,
  limits?: Partial<ReplayLimits>,
): Promise<Value> {
  const run = await context.runtime.replay(handle, limits);
  if (run.status === "failed") {
    throw run.error;
  }
  return run.value;
}

export async function refusedInRequest(
  context: ScenarioContext,
  work: () => PromiseLike<unknown>,
): Promise<Observation> {
  const attempts: string[] = [];
  const run = await context.runtime.replay(async () => {
    attempts.push(await attempt(work));
  });
  const [outcome = "not attempted"] = attempts;
  return observed(outcome === "rejected", `write ${outcome}, request ${run.status}`);
}

export function barrier(parties: number): () => Promise<void> {
  const open = Promise.withResolvers<undefined>();
  let arrived = 0;
  return async () => {
    arrived += 1;
    if (arrived === parties) open.resolve(undefined);
    await Promise.race([open.promise, delay(3_000)]);
  };
}
