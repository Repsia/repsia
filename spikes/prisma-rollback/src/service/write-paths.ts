import type { Prisma, PrismaClient } from "./client.ts";

export type TransactionWithNesting = Prisma.TransactionClient & Pick<PrismaClient, "$transaction">;

export function createOrder(client: PrismaClient, reference: string) {
  return client.order.create({
    data: {
      reference,
      status: "draft",
      customer: { create: { name: `synthetic-customer-${reference}` } },
      lines: {
        create: [
          { sku: "SKU-1", quantity: 1 },
          { sku: "SKU-2", quantity: 2 },
        ],
      },
      auditTrail: { create: [{ action: "created" }] },
    },
  });
}

export function confirmOrder(client: PrismaClient, reference: string) {
  return client.$transaction(async (transaction) => {
    const order = await transaction.order.update({
      where: { reference },
      data: { status: "confirmed" },
    });
    await transaction.auditEntry.create({ data: { orderId: order.id, action: "confirmed" } });
    return order;
  });
}

export function createCustomersInBatch(client: PrismaClient, names: readonly string[]) {
  return client.$transaction(names.map((name) => client.customer.create({ data: { name } })));
}

export function withNesting(transaction: Prisma.TransactionClient): TransactionWithNesting {
  return transaction as TransactionWithNesting;
}

export async function countCustomersRaw(client: PrismaClient, namePrefix: string) {
  const rows = await client.$queryRaw<{ total: bigint }[]>`
    SELECT count(*) AS total FROM customers WHERE name LIKE ${`${namePrefix}%`}`;
  return Number(rows[0]?.total);
}

export function renameCustomerRaw(client: PrismaClient, from: string, to: string) {
  return client.$executeRaw`UPDATE customers SET name = ${to} WHERE name = ${from}`;
}
