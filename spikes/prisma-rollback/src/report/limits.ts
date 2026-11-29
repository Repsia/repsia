import { setTimeout as delay } from "node:timers/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { waitForApplicationSessionsToEnd } from "../database/observations.ts";
import type { PostgresServer } from "../database/postgres-server.ts";
import { createClientWithAdapter, type PrismaClient } from "../service/client.ts";
import { attempt } from "../scenarios/scenario.ts";

export interface LimitProbe {
  readonly question: string;
  readonly observed: string;
}

function idleTransaction(
  client: PrismaClient,
  idleMs: number,
  options?: { readonly timeout?: number; readonly maxWait?: number },
) {
  return attempt(() =>
    client.$transaction(async (transaction) => {
      await delay(idleMs);
      await transaction.customer.count();
    }, options),
  );
}

async function probeQueueing(client: PrismaClient): Promise<string> {
  const holder = idleTransaction(client, 3_000);
  await delay(100);
  const waiting = await idleTransaction(client, 0);
  await holder;
  return waiting;
}

export async function probeTransactionLimits(server: PostgresServer): Promise<LimitProbe[]> {
  const database = await server.createDatabase("plain");
  const connectionString = database.applicationUrl;
  const client = createClientWithAdapter(new PrismaPg({ connectionString, max: 1 }));
  try {
    return [
      {
        question: "Interactive transaction open for 5.5 s with default options",
        observed: await idleTransaction(client, 5_500),
      },
      {
        question: "Same with timeout 15000 ms",
        observed: await idleTransaction(client, 5_500, { timeout: 15_000 }),
      },
      {
        question: "Open for 200 ms with timeout 2^31 ms, above the Node timer range",
        observed: await idleTransaction(client, 200, { timeout: 2 ** 31 }),
      },
      {
        question: "Waiting 2.9 s for the only connection with default maxWait",
        observed: await probeQueueing(client),
      },
    ];
  } finally {
    await client.$disconnect();
    await waitForApplicationSessionsToEnd(database);
  }
}
