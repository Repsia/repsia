import type { AsyncLocalStorage } from "node:async_hooks";
import type { DatabaseFlavor, ScenarioDatabase } from "../database/postgres-server.ts";
import type { PrismaClient } from "../service/client.ts";

export interface ReplayLimits {
  readonly deadlineMs: number;
  readonly signal?: AbortSignal;
}

export const defaultLimits: ReplayLimits = { deadlineMs: 15_000 };

export interface ScopeReport {
  readonly escaped: boolean;
  readonly connectionLost: boolean;
  readonly rejectedStatements: readonly string[];
  readonly ignoredIsolationLevels: number;
}

export const cleanReport: ScopeReport = {
  escaped: false,
  connectionLost: false,
  rejectedStatements: [],
  ignoredIsolationLevels: 0,
};

export type ReplayRun<Value> =
  | { readonly status: "completed"; readonly value: Value; readonly report: ScopeReport }
  | { readonly status: "failed"; readonly error: unknown; readonly report: ScopeReport };

export interface ReplayRuntime {
  readonly client: PrismaClient;
  createIntegratedClient(): PrismaClient;
  replay<Value>(
    handle: () => Promise<Value>,
    limits?: Partial<ReplayLimits>,
  ): Promise<ReplayRun<Value>>;
  close(): Promise<void>;
}

export interface Approach {
  readonly id: "A" | "B" | "C";
  readonly title: string;
  readonly databaseFlavor: DatabaseFlavor;
  open(database: ScenarioDatabase, poolSize: number): Promise<ReplayRuntime>;
}

export class ReplayInterrupted extends Error {}

export function runInScope<Scope, Value>(
  scopes: AsyncLocalStorage<Scope>,
  scope: Scope,
  handle: () => Promise<Value>,
): Promise<Value> {
  return scopes.run(scope, async () => await handle());
}

export function settleWithin<Value>(work: Promise<Value>, limits: ReplayLimits): Promise<Value> {
  const interrupted = Promise.withResolvers<never>();
  const interrupt = (reason: string) => interrupted.reject(new ReplayInterrupted(reason));
  const timer = setTimeout(() => interrupt("replay deadline exceeded"), limits.deadlineMs);
  const onAbort = () => interrupt("client disconnected");
  limits.signal?.addEventListener("abort", onAbort, { once: true });
  if (limits.signal?.aborted === true) {
    onAbort();
  }
  return Promise.race([work, interrupted.promise]).finally(() => {
    clearTimeout(timer);
    limits.signal?.removeEventListener("abort", onAbort);
  });
}
