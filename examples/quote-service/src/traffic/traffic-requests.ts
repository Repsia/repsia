import { catalogItems, seededQuotes } from "../seed/reference-data.ts";
import { createUnissuableCardNumber } from "./card-number.ts";
import { createSeededRandom, type SeededRandom } from "./seeded-random.ts";
import { createSyntheticCustomer } from "./synthetic-customer.ts";

export interface TrafficRequest {
  readonly method: "GET" | "POST";
  readonly path: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: unknown;
}

const destinations = ["US", "CA", "CO", "GB", "DE"];
const activeSkus = catalogItems.filter((item) => item.active).map((item) => item.sku);

export function createTrafficRequests(options: {
  readonly seed: string;
  readonly count: number;
}): TrafficRequest[] {
  const random = createSeededRandom(options.seed);
  return Array.from({ length: options.count }, () => createRequest(random));
}

function createRequest(random: SeededRandom): TrafficRequest {
  const headers = {
    accept: "application/json",
    authorization: `Bearer synthetic-${random.hexadecimal(32)}`,
  };
  const route = random.integerBelow(10);
  if (route === 0) {
    return { method: "GET", path: "/catalog", headers };
  }
  if (route === 1) {
    return { method: "GET", path: `/quotes/${random.pick(seededQuotes).id}`, headers };
  }
  return {
    method: "POST",
    path: "/quotes",
    headers: { ...headers, "content-type": "application/json" },
    body: createQuoteBody(random),
  };
}

function createQuoteBody(random: SeededRandom) {
  return {
    customer: createSyntheticCustomer(random),
    payment: { cardNumber: createUnissuableCardNumber(random) },
    destination: {
      countryCode: random.pick(destinations),
      postalCode: String(random.integerBetween(10_000, 99_999)),
    },
    items: createItems(random),
  };
}

function createItems(random: SeededRandom) {
  const remaining: string[] = [...activeSkus];
  return Array.from({ length: random.integerBetween(1, 4) }, () => {
    const sku = random.pick(remaining);
    remaining.splice(remaining.indexOf(sku), 1);
    const isBulkOrder = random.integerBelow(10) === 0;
    const quantity = isBulkOrder ? random.integerBetween(10, 60) : random.integerBetween(1, 5);
    return { sku, quantity };
  });
}
