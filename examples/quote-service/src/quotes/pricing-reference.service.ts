import { Injectable, UnprocessableEntityException } from "@nestjs/common";
import { PrismaClient } from "../generated/prisma/client.ts";
import { toPricingRule } from "./pricing-rule.ts";
import type { RequestedLine } from "./pricing.ts";
import type { QuoteRequest } from "./quote-request.ts";

@Injectable()
export class PricingReferenceService {
  constructor(private readonly prisma: PrismaClient) {}

  async readRules() {
    const rules = await this.prisma.rule.findMany({
      where: { active: true },
      orderBy: { code: "asc" },
    });
    return rules.map(toPricingRule);
  }

  readSettings() {
    return this.prisma.pricingConfig.findUniqueOrThrow({ where: { id: "default" } });
  }

  async readRequestedLines(items: QuoteRequest["items"]): Promise<RequestedLine[]> {
    const catalog = await this.prisma.catalogItem.findMany({
      where: { active: true, sku: { in: items.map((item) => item.sku) } },
    });
    const catalogBySku = new Map(catalog.map((entry) => [entry.sku, entry]));
    return items.map(({ sku, quantity }, index) => {
      const entry = catalogBySku.get(sku);
      if (entry === undefined) {
        throw new UnprocessableEntityException(`items.${String(index)}.sku is not available`);
      }
      return { sku, quantity, unitPrice: entry.unitPrice, weightGrams: entry.weightGrams };
    });
  }
}
