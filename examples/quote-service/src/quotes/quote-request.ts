import { z } from "zod";

const itemSchema = z.strictObject({
  sku: z.string().min(1).max(64),
  quantity: z.int().min(1).max(1000),
});

export const quoteRequestSchema = z.strictObject({
  customer: z.strictObject({
    name: z.string().min(1).max(120),
    email: z.email().max(254),
    phone: z.string().min(1).max(32),
  }),
  payment: z.strictObject({ cardNumber: z.string().regex(/^\d{13,19}$/) }),
  destination: z.strictObject({
    countryCode: z.string().regex(/^[A-Z]{2}$/),
    postalCode: z.string().min(1).max(16),
  }),
  items: z.array(itemSchema).min(1).max(50),
});

export type QuoteRequest = z.infer<typeof quoteRequestSchema>;
