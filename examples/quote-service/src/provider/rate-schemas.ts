import { z } from "zod";
import { Prisma } from "../generated/prisma/client.ts";

const amountSchema = z
  .string()
  .regex(/^\d{1,10}\.\d{2}$/)
  .transform((amount) => new Prisma.Decimal(amount));

const serviceLevelSchema = z.string().min(1).max(32);

export const shippingRatesSchema = z.object({
  currency: z.string(),
  rates: z
    .array(
      z.object({
        serviceLevel: serviceLevelSchema,
        amount: amountSchema,
        estimatedDays: z.int().min(0),
      }),
    )
    .min(1)
    .max(10),
});

export const insuranceQuoteSchema = z.object({
  currency: z.string(),
  serviceLevel: serviceLevelSchema,
  amount: amountSchema,
});
