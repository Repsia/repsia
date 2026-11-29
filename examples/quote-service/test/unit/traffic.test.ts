import { describe, expect, it } from "vitest";
import { quoteRequestSchema } from "../../src/quotes/quote-request.ts";
import { catalogItems, seededQuotes } from "../../src/seed/reference-data.ts";
import { createTrafficRequests } from "../../src/traffic/traffic-requests.ts";

const requests = createTrafficRequests({ seed: "42", count: 500 });
const quoteCreations = requests.filter((request) => request.method === "POST");

function passesLuhnCheck(digits: string): boolean {
  const sum = [...digits].reverse().reduce((total, digit, index) => {
    const doubled = Number(digit) * (index % 2 === 0 ? 1 : 2);
    return total + (doubled > 9 ? doubled - 9 : doubled);
  }, 0);
  return sum % 10 === 0;
}

describe("synthetic traffic", () => {
  it("creates the requested number of requests covering every route", () => {
    const routes = new Set(
      requests.map((request) => request.path.replace(/[0-9a-f-]{36}$/, ":id")),
    );

    expect(requests).toHaveLength(500);
    expect([...routes].sort()).toEqual(["/catalog", "/quotes", "/quotes/:id"]);
  });

  it("only creates quote requests the service accepts", () => {
    const activeSkus = new Set<string>(
      catalogItems.filter((item) => item.active).map((item) => item.sku),
    );

    for (const request of quoteCreations) {
      const body = quoteRequestSchema.parse(request.body);
      expect(body.items.every((item) => activeSkus.has(item.sku))).toBe(true);
    }
  });

  it("only reads quotes that the seed creates", () => {
    const seededPaths = new Set(seededQuotes.map((quote) => `/quotes/${quote.id}`));
    const reads = requests.filter((request) => request.path.startsWith("/quotes/"));

    expect(reads.every((request) => seededPaths.has(request.path))).toBe(true);
  });

  it("carries personal data that is recognisably fake", () => {
    for (const request of quoteCreations) {
      const { customer } = quoteRequestSchema.parse(request.body);
      expect(customer.email).toMatch(/^[a-z]+\.[a-z]+\.\d+@example\.com$/);
      expect(customer.phone).toMatch(/^\+1-\d{3}-555-01\d{2}$/);
    }
  });

  it("carries card-like numbers that no issuer can own but scrubbers can detect", () => {
    for (const request of quoteCreations) {
      const { cardNumber } = quoteRequestSchema.parse(request.body).payment;
      expect(cardNumber).toMatch(/^000000\d{10}$/);
      expect(passesLuhnCheck(cardNumber)).toBe(true);
    }
  });

  it("authorises every request with a synthetic bearer token", () => {
    for (const request of requests) {
      expect(request.headers["authorization"]).toMatch(/^Bearer synthetic-[0-9a-f]{32}$/);
    }
  });

  it("changes with the seed and keeps its prefix when the count grows", () => {
    const shorter = createTrafficRequests({ seed: "42", count: 10 });

    expect(shorter).toEqual(requests.slice(0, 10));
    expect(createTrafficRequests({ seed: "43", count: 10 })).not.toEqual(shorter);
  });
});
