import type { PrismaClient } from "./client.ts";

export function readOrderOutcome(client: PrismaClient, reference: string) {
  return client.order.findUnique({
    where: { reference },
    include: { customer: true, lines: true, auditTrail: true },
  });
}

export async function customerExists(client: PrismaClient, name: string): Promise<boolean> {
  return (await client.customer.count({ where: { name } })) === 1;
}
