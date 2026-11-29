import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import type { ScenarioDatabase } from "../database/postgres-server.ts";
import { createClientWithAdapter, type PrismaClient } from "../service/client.ts";
import { installClientGate, type ClientGate } from "./client-gate.ts";
import { assertCommitGuard } from "./commit-guard.ts";
import { isolateFindUnique } from "./find-unique-isolation.ts";
import { PinnedScope, ScopeViolation, type Statement } from "./pinned-scope.ts";
import {
  cleanReport,
  defaultLimits,
  runInScope,
  settleWithin,
  type Approach,
  type ReplayLimits,
  type ReplayRun,
  type ReplayRuntime,
  type ScopeReport,
} from "./replay-runtime.ts";

interface PinnedPool {
  readonly pool: pg.Pool;
  readonly acquire: () => Promise<pg.PoolClient>;
}

function activeScope(scopes: AsyncLocalStorage<PinnedScope>): PinnedScope {
  const scope = scopes.getStore();
  if (scope === undefined) {
    throw new ScopeViolation("database access outside a replay scope");
  }
  return scope;
}

function createPinnedPool(
  connectionString: string,
  poolSize: number,
  scopes: AsyncLocalStorage<PinnedScope>,
  gate: ClientGate | undefined,
): PinnedPool {
  const pool = new pg.Pool({ connectionString, max: poolSize });
  pool.on("connect", (client) => gate?.permit(client));
  pool.on("error", () => undefined);
  const acquire = pool.connect.bind(pool);
  Object.assign(pool, {
    query: async (query: Statement | string, values?: unknown[]) =>
      activeScope(scopes).runStandalone(toStatement(query, values)),
    connect: async () => {
      const session = activeScope(scopes).openTransactionSession();
      const client = {
        query: (query: Statement | string, values?: unknown[]) =>
          session.query(toStatement(query, values)),
        release: () => session.release(),
        on: () => client,
        removeListener: () => client,
      };
      return client;
    },
  });
  return { pool, acquire };
}

function toStatement(query: Statement | string, values: unknown[] | undefined): Statement {
  return typeof query === "string" ? { text: query, values } : query;
}

function createAdapter(pool: pg.Pool): PrismaPg {
  return new PrismaPg(pool, { disposeExternalPool: false });
}

async function assertAdapterUsesPool(pool: pg.Pool): Promise<void> {
  const adapter = await createAdapter(pool).connect();
  const usesPool = adapter.underlyingDriver() === pool;
  await adapter.dispose();
  if (!usesPool) {
    throw new Error("replay refuses to start: the adapter ignored the pinned pool");
  }
}

async function replayOnPinnedConnection<Value>(
  pinned: PinnedPool,
  scopes: AsyncLocalStorage<PinnedScope>,
  handle: () => Promise<Value>,
  limits: ReplayLimits,
): Promise<ReplayRun<Value>> {
  let scope: PinnedScope;
  try {
    scope = await PinnedScope.open(await pinned.acquire(), randomUUID(), limits);
  } catch (error) {
    return { status: "failed", error, report: cleanReport };
  }
  const outcome = await settleWithin(runInScope(scopes, scope, handle), limits).then(
    (value) => ({ status: "completed" as const, value }),
    (error: unknown) => ({ status: "failed" as const, error }),
  );
  const report = await scope.close();
  const violation = describeViolation(report);
  if (violation !== undefined && outcome.status === "completed") {
    return { status: "failed", error: new ScopeViolation(violation), report };
  }
  return { ...outcome, report };
}

function describeViolation(report: ScopeReport): string | undefined {
  if (report.escaped) return "the request escaped its transaction";
  if (report.connectionLost) return "the pinned connection was lost";
  if (report.rejectedStatements.length > 0) return "the request tried to bypass its scope";
  return undefined;
}

async function openPinnedRuntime(
  database: ScenarioDatabase,
  poolSize: number,
  failClosed: boolean,
): Promise<ReplayRuntime> {
  const scopes = new AsyncLocalStorage<PinnedScope>();
  const gate = failClosed
    ? installClientGate(() => scopes.getStore()?.rejectStatement("client outside the pinned pool"))
    : undefined;
  const pinned = createPinnedPool(database.applicationUrl, poolSize, scopes, gate);
  await assertAdapterUsesPool(pinned.pool);
  const clients: PrismaClient[] = [];
  const createIntegratedClient = () => {
    const client = createClientWithAdapter(createAdapter(pinned.pool));
    clients.push(client);
    return failClosed ? isolateFindUnique(client, () => scopes.getStore()) : client;
  };
  return {
    client: createIntegratedClient(),
    createIntegratedClient,
    replay: (handle, requested = {}) =>
      replayOnPinnedConnection(pinned, scopes, handle, { ...defaultLimits, ...requested }),
    async close() {
      await Promise.all(clients.map((client) => client.$disconnect()));
      await pinned.pool.end();
      gate?.uninstall();
    },
  };
}

export const pinnedConnection: Approach = {
  id: "B",
  title: "pg.Pool wrapper pinning one connection, app transactions as savepoints",
  databaseFlavor: "plain",
  open: (database, poolSize) => openPinnedRuntime(database, poolSize, false),
};

export const failClosedPinnedConnection: Approach = {
  id: "C",
  title: "B + pg.Client gate + deferred commit guard + findUnique isolation",
  databaseFlavor: "guarded",
  async open(database, poolSize) {
    await assertCommitGuard(database.applicationUrl);
    return openPinnedRuntime(database, poolSize, true);
  },
};
