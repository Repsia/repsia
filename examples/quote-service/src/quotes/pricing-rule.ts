import type { Prisma, Rule } from "../generated/prisma/client.ts";

export interface VolumeDiscountRule {
  readonly kind: "VOLUME_DISCOUNT";
  readonly code: string;
  readonly minimumQuantity: number;
  readonly percentage: Prisma.Decimal;
}

export interface DestinationFeeRule {
  readonly kind: "DESTINATION_FEE";
  readonly code: string;
  readonly description: string;
  readonly countryCode: string;
  readonly amount: Prisma.Decimal;
}

export type PricingRule = VolumeDiscountRule | DestinationFeeRule;

export function toPricingRule(rule: Rule): PricingRule {
  const { code, description, minimumQuantity, percentage, countryCode, amount } = rule;
  switch (rule.kind) {
    case "VOLUME_DISCOUNT":
      if (minimumQuantity === null || percentage === null) {
        throw new IncompleteRuleError(code);
      }
      return { kind: rule.kind, code, minimumQuantity, percentage };
    case "DESTINATION_FEE":
      if (countryCode === null || amount === null) {
        throw new IncompleteRuleError(code);
      }
      return { kind: rule.kind, code, description, countryCode, amount };
  }
}

class IncompleteRuleError extends Error {
  override readonly name = "IncompleteRuleError";

  constructor(ruleCode: string) {
    super(`Pricing rule ${ruleCode} is incomplete`);
  }
}
