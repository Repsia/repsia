import type { PrismaClient } from "../generated/prisma/client.ts";
import { catalogItems, pricingConfig, pricingRules, seededQuotes } from "./reference-data.ts";

export async function seedDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction([
    prisma.catalogItem.createMany({ data: [...catalogItems] }),
    prisma.pricingConfig.create({ data: pricingConfig }),
    prisma.rule.createMany({ data: [...pricingRules] }),
    ...seededQuotes.map(({ items, fees, rates, ...quote }) =>
      prisma.quote.create({
        data: {
          ...quote,
          items: { createMany: { data: [...items] } },
          fees: { createMany: { data: [...fees] } },
          rates: { createMany: { data: [...rates] } },
        },
      }),
    ),
  ]);
}
