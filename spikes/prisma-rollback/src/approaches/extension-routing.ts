import { AsyncLocalStorage } from "node:async_hooks";
import { PrismaPg } from "@prisma/adapter-pg";
import { createClientWithAdapter, type Prisma, type PrismaClient } from "../service/client.ts";
import {
  cleanReport,
  defaultLimits,
  runInScope,
  settleWithin,
  type Approach,
  type ReplayRun,
} from "./replay-runtime.ts";

interface RoutedScope {
  readonly transaction: Prisma.TransactionClient;
  savepointCount: number;
  closed: boolean;
}

type Operation = (...args: unknown[]) => Promise<unknown>;
type BatchOrCallback = PromiseLike<unknown>[] | ((client: PrismaClient) => Promise<unknown>);

const rollbackRequested = new Error("rollback requested by the replay scope");

function activeScope(scopes: AsyncLocalStorage<RoutedScope>): RoutedScope {
  const scope = scopes.getStore();
  if (scope === undefined || scope.closed) {
    throw new Error("database access outside an open replay scope");
  }
  return scope;
}

function runOnTransaction(
  transaction: Prisma.TransactionClient,
  model: string | undefined,
  operation: string,
  args: unknown,
): Promise<unknown> {
  const owner = transaction as unknown as Record<string, unknown>;
  if (model === undefined) {
    const raw = owner[operation] as Operation;
    return Array.isArray(args) ? raw.apply(owner, args as unknown[]) : raw.call(owner, args);
  }
  const delegateName = `${model.charAt(0).toLowerCase()}${model.slice(1)}`;
  const delegate = owner[delegateName] as Record<string, Operation>;
  return (delegate[operation] as Operation).call(delegate, args);
}

async function underSavepoint<Value>(
  scope: RoutedScope,
  work: () => Promise<Value>,
): Promise<Value> {
  scope.savepointCount += 1;
  const savepoint = `repsia_routed_${String(scope.savepointCount)}`;
  await scope.transaction.$executeRawUnsafe(`SAVEPOINT ${savepoint}`);
  try {
    const value = await work();
    await scope.transaction.$executeRawUnsafe(`RELEASE SAVEPOINT ${savepoint}`);
    return value;
  } catch (error) {
    await scope.transaction.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${savepoint}`);
    throw error;
  }
}

async function runInOrder(queries: readonly PromiseLike<unknown>[]): Promise<unknown[]> {
  const results: unknown[] = [];
  for (const query of queries) {
    results.push(await query);
  }
  return results;
}

function routeToScope(base: PrismaClient, scopes: AsyncLocalStorage<RoutedScope>): PrismaClient {
  const routed: PrismaClient = base.$extends({
    query: {
      $allOperations({ model, operation, args }) {
        return runOnTransaction(activeScope(scopes).transaction, model, operation, args);
      },
    },
    client: {
      async $transaction(input: BatchOrCallback) {
        const scope = activeScope(scopes);
        return underSavepoint(scope, () =>
          typeof input === "function" ? input(routed) : runInOrder(input),
        );
      },
    },
  }) as unknown as PrismaClient;
  return routed;
}

export const extensionRouting: Approach = {
  id: "A",
  title: "Prisma extension + AsyncLocalStorage + one interactive transaction",
  databaseFlavor: "plain",
  open(database, poolSize) {
    const scopes = new AsyncLocalStorage<RoutedScope>();
    const bases: PrismaClient[] = [];
    const createBase = () => {
      const adapter = new PrismaPg({ connectionString: database.applicationUrl, max: poolSize });
      const base = createClientWithAdapter(adapter);
      bases.push(base);
      return base;
    };
    const primary = createBase();
    return Promise.resolve({
      client: routeToScope(primary, scopes),
      createIntegratedClient: () => routeToScope(createBase(), scopes),
      async replay<Value>(handle: () => Promise<Value>, requested = {}) {
        const limits = { ...defaultLimits, ...requested };
        let run: ReplayRun<Value> | undefined;
        try {
          await primary.$transaction(
            async (transaction) => {
              const scope: RoutedScope = { transaction, savepointCount: 0, closed: false };
              const timeout = String(Math.ceil(limits.deadlineMs));
              await transaction.$executeRawUnsafe(`SET LOCAL statement_timeout = ${timeout}`);
              try {
                const value = await settleWithin(runInScope(scopes, scope, handle), limits);
                await transaction.$executeRawUnsafe("SELECT 1");
                run = { status: "completed", value, report: cleanReport };
              } finally {
                scope.closed = true;
              }
              throw rollbackRequested;
            },
            { maxWait: 60_000, timeout: limits.deadlineMs + 5_000 },
          );
        } catch (error) {
          if (error !== rollbackRequested) {
            return { status: "failed" as const, error, report: cleanReport };
          }
        }
        if (run === undefined) {
          throw new Error("the replay transaction ended without a result");
        }
        return run;
      },
      async close() {
        await Promise.all(bases.map((base) => base.$disconnect()));
      },
    });
  },
};
