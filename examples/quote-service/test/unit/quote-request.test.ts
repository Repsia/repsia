import { describe, expect, it } from "vitest";
import { quoteRequestSchema } from "../../src/quotes/quote-request.ts";
import { validQuoteRequest } from "../support/quote-request.ts";

describe("quote request", () => {
  it("accepts a complete request", () => {
    expect(quoteRequestSchema.safeParse(validQuoteRequest).success).toBe(true);
  });

  it.each([
    ["no items", { items: [] }],
    ["a zero quantity", { items: [{ sku: "CABLE-USB", quantity: 0 }] }],
    ["a fractional quantity", { items: [{ sku: "CABLE-USB", quantity: 1.5 }] }],
    ["too many items", { items: Array(51).fill({ sku: "CABLE-USB", quantity: 1 }) }],
    ["a malformed email", { customer: { ...validQuoteRequest.customer, email: "ada" } }],
    ["a short card number", { payment: { cardNumber: "1234" } }],
    ["a lowercase country", { destination: { countryCode: "ca", postalCode: "H2Y" } }],
    ["an unknown property", { coupon: "FREE" }],
  ])("rejects %s", (_reason, change) => {
    expect(quoteRequestSchema.safeParse({ ...validQuoteRequest, ...change }).success).toBe(false);
  });
});
