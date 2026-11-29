import { describe, expect, it } from "vitest";
import { Prisma } from "../../src/generated/prisma/client.ts";
import { toPricingRule } from "../../src/quotes/pricing-rule.ts";

const emptyRule = {
  code: "RULE",
  description: "A rule",
  active: true,
  minimumQuantity: null,
  countryCode: null,
  percentage: null,
  amount: null,
};

describe("pricing rules", () => {
  it.each(["VOLUME_DISCOUNT", "DESTINATION_FEE"] as const)(
    "rejects an incomplete %s rule",
    (kind) => {
      expect(() => toPricingRule({ ...emptyRule, kind })).toThrow("RULE");
    },
  );

  it("reads a complete volume discount", () => {
    const rule = toPricingRule({
      ...emptyRule,
      kind: "VOLUME_DISCOUNT",
      minimumQuantity: 10,
      percentage: new Prisma.Decimal("5"),
    });

    expect(rule).toMatchObject({ kind: "VOLUME_DISCOUNT", minimumQuantity: 10 });
  });
});
