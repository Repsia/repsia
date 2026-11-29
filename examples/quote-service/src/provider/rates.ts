import type { Prisma } from "../generated/prisma/client.ts";

export interface ShippingRate {
  readonly serviceLevel: string;
  readonly amount: Prisma.Decimal;
  readonly estimatedDays: number;
}

export interface InsuranceRate {
  readonly serviceLevel: string;
  readonly amount: Prisma.Decimal;
}
