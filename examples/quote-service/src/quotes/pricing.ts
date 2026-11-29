import type { Prisma } from "../generated/prisma/client.ts";
import type { InsuranceRate, ShippingRate } from "../provider/rates.ts";
import { roundToCents, sumMoney, zeroMoney } from "./money.ts";
import type { DestinationFeeRule, PricingRule, VolumeDiscountRule } from "./pricing-rule.ts";

export interface RequestedLine {
  readonly sku: string;
  readonly quantity: number;
  readonly unitPrice: Prisma.Decimal;
  readonly weightGrams: number;
}

export interface PricingSettings {
  readonly currency: string;
  readonly taxRate: Prisma.Decimal;
  readonly handlingFee: Prisma.Decimal;
}

export type PricedLines = ReturnType<typeof priceLines>;

export type PricedQuote = ReturnType<typeof priceQuote>;

export function priceLines(requested: readonly RequestedLine[], rules: readonly PricingRule[]) {
  const lines = requested.map((line, index) => priceLine(line, index + 1, rules));
  const subtotal = sumMoney(requested.map((line) => line.unitPrice.times(line.quantity)));
  const discountTotal = sumMoney(lines.map((line) => line.discount));
  return {
    lines,
    subtotal,
    discountTotal,
    merchandiseTotal: subtotal.minus(discountTotal),
    totalWeightGrams: requested.reduce(
      (total, line) => total + line.weightGrams * line.quantity,
      0,
    ),
  };
}

export function priceQuote(input: {
  readonly lines: PricedLines;
  readonly rules: readonly PricingRule[];
  readonly settings: PricingSettings;
  readonly countryCode: string;
  readonly rates: {
    readonly shipping: readonly ShippingRate[];
    readonly insurance: InsuranceRate;
  };
}) {
  const { lines, rules, settings, countryCode, rates } = input;
  const fees = chargeFees(rules, settings, countryCode);
  const feeTotal = sumMoney(fees.map((fee) => fee.amount));
  const chosenShipping = cheapestRate(rates.shipping);
  const taxableTotal = lines.merchandiseTotal.plus(feeTotal);
  const taxTotal = roundToCents(taxableTotal.times(settings.taxRate));
  return {
    ...lines,
    currency: settings.currency,
    fees,
    feeTotal,
    rates: [
      ...rates.shipping.map((rate) => ({
        ...rate,
        kind: "SHIPPING" as const,
        selected: rate === chosenShipping,
      })),
      { ...rates.insurance, kind: "INSURANCE" as const, estimatedDays: null, selected: true },
    ],
    shippingTotal: chosenShipping.amount,
    insuranceTotal: rates.insurance.amount,
    taxTotal,
    total: sumMoney([taxableTotal, chosenShipping.amount, rates.insurance.amount, taxTotal]),
  };
}

function priceLine(line: RequestedLine, position: number, rules: readonly PricingRule[]) {
  const gross = line.unitPrice.times(line.quantity);
  const percentage = bestDiscountPercentage(rules, line.quantity);
  const discount = roundToCents(gross.times(percentage).dividedBy(100));
  return {
    position,
    sku: line.sku,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    discount,
    lineTotal: gross.minus(discount),
  };
}

function bestDiscountPercentage(rules: readonly PricingRule[], quantity: number): Prisma.Decimal {
  return rules
    .filter((rule): rule is VolumeDiscountRule => rule.kind === "VOLUME_DISCOUNT")
    .filter((rule) => quantity >= rule.minimumQuantity)
    .reduce(
      (best, rule) => (rule.percentage.greaterThan(best) ? rule.percentage : best),
      zeroMoney,
    );
}

function chargeFees(rules: readonly PricingRule[], settings: PricingSettings, countryCode: string) {
  const destinationFees = rules
    .filter((rule): rule is DestinationFeeRule => rule.kind === "DESTINATION_FEE")
    .filter((rule) => rule.countryCode === countryCode)
    .map(({ code, description, amount }) => ({ code, description, amount }));
  const handlingFee = { code: "HANDLING", description: "Handling", amount: settings.handlingFee };
  return [...destinationFees, handlingFee].sort((first, second) =>
    first.code < second.code ? -1 : 1,
  );
}

function cheapestRate(rates: readonly ShippingRate[]): ShippingRate {
  const [first, ...others] = rates;
  if (first === undefined) {
    throw new Error("No shipping rate to choose from");
  }
  return others.reduce(
    (cheapest, rate) => (rate.amount.lessThan(cheapest.amount) ? rate : cheapest),
    first,
  );
}
