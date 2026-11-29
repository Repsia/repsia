import { describe, expect, it } from "vitest";
import { Prisma } from "../../src/generated/prisma/client.ts";
import { priceLines, priceQuote } from "../../src/quotes/pricing.ts";
import type { PricingRule } from "../../src/quotes/pricing-rule.ts";

const money = (value: string) => new Prisma.Decimal(value);

const rules: readonly PricingRule[] = [
  { kind: "VOLUME_DISCOUNT", code: "VOLUME-10", minimumQuantity: 10, percentage: money("5") },
  { kind: "VOLUME_DISCOUNT", code: "VOLUME-50", minimumQuantity: 50, percentage: money("12.5") },
  {
    kind: "DESTINATION_FEE",
    code: "DEST-CA",
    countryCode: "CA",
    description: "Delivery to Canada",
    amount: money("7"),
  },
];

const cable = { sku: "CABLE-USB", unitPrice: money("3.25"), weightGrams: 80 };

const config = { currency: "USD", taxRate: money("0.0825"), handlingFee: money("2.50") };

const rates = {
  shipping: [
    { serviceLevel: "express", amount: money("20.10"), estimatedDays: 2 },
    { serviceLevel: "ground", amount: money("7.40"), estimatedDays: 5 },
  ],
  insurance: { serviceLevel: "standard", amount: money("0.62") },
};

describe("line pricing", () => {
  it.each([
    [9, "0.00", "29.25"],
    [10, "1.63", "30.87"],
    [50, "20.31", "142.19"],
  ])("prices %i units with the best volume discount", (quantity, discount, lineTotal) => {
    const priced = priceLines([{ ...cable, quantity }], rules);
    const [line] = priced.lines;

    expect(line?.discount.toFixed(2)).toBe(discount);
    expect(line?.lineTotal.toFixed(2)).toBe(lineTotal);
  });

  it("adds up amounts, weight and positions across lines", () => {
    const priced = priceLines(
      [
        { ...cable, quantity: 10 },
        { sku: "WIDGET-L", unitPrice: money("12.00"), weightGrams: 600, quantity: 2 },
      ],
      rules,
    );

    expect(priced.lines.map((line) => line.position)).toEqual([1, 2]);
    expect(priced.subtotal.toFixed(2)).toBe("56.50");
    expect(priced.discountTotal.toFixed(2)).toBe("1.63");
    expect(priced.merchandiseTotal.toFixed(2)).toBe("54.87");
    expect(priced.totalWeightGrams).toBe(2000);
  });
});

describe("quote pricing", () => {
  const lines = priceLines([{ ...cable, quantity: 10 }], rules);

  it("charges handling and destination fees, the cheapest shipping, insurance and tax", () => {
    const quote = priceQuote({ lines, rules, settings: config, countryCode: "CA", rates });

    expect(quote.fees.map((fee) => [fee.code, fee.amount.toFixed(2)])).toEqual([
      ["DEST-CA", "7.00"],
      ["HANDLING", "2.50"],
    ]);
    expect(quote.feeTotal.toFixed(2)).toBe("9.50");
    expect(quote.shippingTotal.toFixed(2)).toBe("7.40");
    expect(quote.insuranceTotal.toFixed(2)).toBe("0.62");
    expect(quote.taxTotal.toFixed(2)).toBe("3.33");
    expect(quote.total.toFixed(2)).toBe("51.72");
  });

  it("records every rate and marks the chosen ones", () => {
    const quote = priceQuote({ lines, rules, settings: config, countryCode: "CA", rates });

    expect(quote.rates.map((rate) => [rate.kind, rate.serviceLevel, rate.selected])).toEqual([
      ["SHIPPING", "express", false],
      ["SHIPPING", "ground", true],
      ["INSURANCE", "standard", true],
    ]);
  });

  it("charges only handling for a destination without a fee rule", () => {
    const quote = priceQuote({ lines, rules, settings: config, countryCode: "US", rates });

    expect(quote.fees.map((fee) => fee.code)).toEqual(["HANDLING"]);
  });
});
