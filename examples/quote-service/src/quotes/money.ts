import { Prisma } from "../generated/prisma/client.ts";

export const zeroMoney = new Prisma.Decimal(0);

export function roundToCents(amount: Prisma.Decimal): Prisma.Decimal {
  return amount.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function sumMoney(amounts: readonly Prisma.Decimal[]): Prisma.Decimal {
  return amounts.reduce((total, amount) => total.plus(amount), zeroMoney);
}
