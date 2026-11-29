import {
  requireAmountInCents,
  requireObject,
  requireText,
  requireWholeNumber,
} from "./request-fields.ts";
import { formatCents, seededCents } from "./seeded-amount.ts";

const shippingServices = [
  { serviceLevel: "ground", baseCents: 600, centsPerKilogram: 90, estimatedDays: 5 },
  { serviceLevel: "express", baseCents: 1800, centsPerKilogram: 220, estimatedDays: 2 },
] as const;

export function quoteShippingRates(seed: string, body: unknown) {
  const request = requireObject(body);
  const destination = requireObject(request["destination"]);
  requireText(destination["countryCode"]);
  requireText(destination["postalCode"]);
  requireText(requireObject(request["recipient"])["name"]);
  const kilograms = Math.ceil(requireWholeNumber(request["totalWeightGrams"]) / 1000);
  return {
    currency: "USD",
    rates: shippingServices.map((service) => ({
      serviceLevel: service.serviceLevel,
      amount: formatCents(
        service.baseCents +
          service.centsPerKilogram * kilograms +
          seededCents(seed, [service.serviceLevel, request], 500),
      ),
      estimatedDays: service.estimatedDays,
    })),
  };
}

export function quoteInsurance(seed: string, body: unknown) {
  const request = requireObject(body);
  const declaredCents = requireAmountInCents(request["declaredValue"]);
  const currency = requireText(request["currency"]);
  requireText(requireObject(request["contact"])["email"]);
  const premiumCents = Math.round(declaredCents * 0.015) + seededCents(seed, request, 200);
  return { currency, serviceLevel: "standard", amount: formatCents(premiumCents) };
}
