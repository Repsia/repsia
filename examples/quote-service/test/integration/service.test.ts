import { createServer } from "node:http";
import { createProviderServer } from "@repsia/provider-mock";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { catalogItems, seededQuotes } from "../../src/seed/reference-data.ts";
import { createTrafficRequests } from "../../src/traffic/traffic-requests.ts";
import { sendRequests } from "../../src/traffic/send-requests.ts";
import { startDisposableDatabase } from "../support/disposable-database.ts";
import { getJson, postJson } from "../support/http-client.ts";
import { listenOnLoopback } from "../support/listen.ts";
import { validQuoteRequest } from "../support/quote-request.ts";
import { startService } from "../support/running-service.ts";

let database: Awaited<ReturnType<typeof startDisposableDatabase>>;
let provider: Awaited<ReturnType<typeof listenOnLoopback>>;
let service: Awaited<ReturnType<typeof startService>>;

beforeAll(async () => {
  database = await startDisposableDatabase();
  provider = await listenOnLoopback(createProviderServer({ seed: "1" }));
  service = await startService({ databaseUrl: database.url, providerBaseUrl: provider.url });
});

afterAll(async () => {
  await service.stop();
  await provider.close();
  await database.stop();
});

async function readReferenceData() {
  return Promise.all([
    database.prisma.catalogItem.findMany({ orderBy: { sku: "asc" } }),
    database.prisma.rule.findMany({ orderBy: { code: "asc" } }),
    database.prisma.pricingConfig.findMany(),
  ]);
}

async function countQuoteRows() {
  return Promise.all([
    database.prisma.quote.count(),
    database.prisma.quoteItem.count(),
    database.prisma.quoteFee.count(),
    database.prisma.quoteRate.count(),
  ]);
}

describe("GET /catalog", () => {
  it("lists the active items by SKU", async () => {
    const answer = await getJson(`${service.url}/catalog`);
    const activeSkus = catalogItems.filter((item) => item.active).map((item) => item.sku);

    expect(answer.status).toBe(200);
    expect(answer.body).toMatchObject({ items: activeSkus.sort().map((sku) => ({ sku })) });
  });
});

describe("GET /quotes/:id", () => {
  it("returns a stored quote with its relations", async () => {
    const answer = await getJson(`${service.url}/quotes/${seededQuotes[1].id}`);

    expect(answer.status).toBe(200);
    expect(answer.body).toMatchObject({
      total: "51.72",
      payment: { cardLastFour: "0002" },
      items: [{ sku: "CABLE-USB", lineTotal: "30.87" }],
      fees: [{ code: "DEST-CA" }, { code: "HANDLING" }],
      rates: [{ kind: "SHIPPING" }, { kind: "INSURANCE", estimatedDays: null }],
    });
  });

  it.each([
    ["00000000-0000-4000-8000-00000000ffff", 404],
    ["not-an-id", 400],
  ])("answers %s with %i", async (id, status) => {
    const answer = await getJson(`${service.url}/quotes/${id}`);

    expect(answer.status).toBe(status);
  });
});

describe("POST /quotes", () => {
  it("answers with the quote it stored", async () => {
    const created = await postJson(`${service.url}/quotes`, validQuoteRequest);
    const { id } = created.body as { id: string };

    expect(created.status).toBe(201);
    expect(await getJson(`${service.url}/quotes/${id}`)).toEqual({ ...created, status: 200 });
  });

  it("never modifies reference data or existing quotes", async () => {
    const referenceData = await readReferenceData();
    const existing = await getJson(`${service.url}/quotes/${seededQuotes[0].id}`);

    await postJson(`${service.url}/quotes`, validQuoteRequest);

    expect(await readReferenceData()).toEqual(referenceData);
    expect(await getJson(`${service.url}/quotes/${seededQuotes[0].id}`)).toEqual(existing);
  });

  it("accepts every request of the traffic generator", async () => {
    const requests = createTrafficRequests({ seed: "42", count: 100 });

    const countsByStatus = await sendRequests(new URL(service.url), requests);

    expect([...countsByStatus.keys()].sort()).toEqual([200, 201]);
  });
});

describe("POST /quotes failures", () => {
  let rowsBefore: number[];
  let eventsBefore: number;

  beforeEach(async () => {
    rowsBefore = await countQuoteRows();
    eventsBefore = service.events.publishedEvents().length;
  });

  async function expectNothingHappened() {
    expect(await countQuoteRows()).toEqual(rowsBefore);
    expect(service.events.publishedEvents()).toHaveLength(eventsBefore);
  }

  it("names invalid fields without repeating their values", async () => {
    const customer = { ...validQuoteRequest.customer, email: "private-value" };

    const answer = await postJson(`${service.url}/quotes`, { ...validQuoteRequest, customer });

    expect(answer.status).toBe(400);
    expect(answer.body).toEqual({ message: "invalid request", invalidFields: ["customer.email"] });
    await expectNothingHappened();
  });

  it("rejects a body that is not JSON", async () => {
    const answer = await postJson(`${service.url}/quotes`, "{");

    expect(answer.status).toBe(400);
    await expectNothingHappened();
  });

  it.each(["UNKNOWN", "LEGACY-HUB"])("rejects the unavailable item %s", async (sku) => {
    const items = [{ sku, quantity: 1 }];

    const answer = await postJson(`${service.url}/quotes`, { ...validQuoteRequest, items });

    expect(answer.status).toBe(422);
    await expectNothingHappened();
  });

  it("rolls back every row and publishes nothing when a write fails", async () => {
    await database.prisma
      .$executeRaw`ALTER TABLE quote_rate ADD CONSTRAINT refuse_rates CHECK (false) NOT VALID`;
    try {
      const answer = await postJson(`${service.url}/quotes`, validQuoteRequest);

      expect(answer).toEqual({
        status: 500,
        body: { statusCode: 500, message: "internal error" },
      });
      await expectNothingHappened();
    } finally {
      await database.prisma.$executeRaw`ALTER TABLE quote_rate DROP CONSTRAINT refuse_rates`;
    }
  });

  it("logs failures without any part of the request", async () => {
    const logged = service.logLines.join("\n");

    expect(logged).toContain("Request failed with");
    for (const value of [validQuoteRequest.customer.email, validQuoteRequest.customer.name]) {
      expect(logged).not.toContain(value);
    }
  });
});

describe("POST /quotes with a failing provider", () => {
  const usableShipping = {
    currency: "USD",
    rates: [{ serviceLevel: "ground", amount: "5.00", estimatedDays: 5 }],
  };

  async function createQuoteAgainst(replies: Record<string, { status: number; body: string }>) {
    const failingProvider = await listenOnLoopback(
      createServer((request, response) => {
        const reply = replies[request.url ?? ""] ?? { status: 404, body: "{}" };
        request.resume();
        response.writeHead(reply.status, { "content-type": "application/json" }).end(reply.body);
      }),
    );
    const isolated = await startService({
      databaseUrl: database.url,
      providerBaseUrl: failingProvider.url,
    });
    const rowsBefore = await countQuoteRows();
    const answer = await postJson(`${isolated.url}/quotes`, validQuoteRequest);
    const outcome = {
      status: answer.status,
      storedNothing: JSON.stringify(await countQuoteRows()) === JSON.stringify(rowsBefore),
      publishedEvents: isolated.events.publishedEvents().length,
    };
    await isolated.stop();
    await failingProvider.close();
    return outcome;
  }

  const rejected = { status: 502, storedNothing: true, publishedEvents: 0 };
  const shipping = { status: 200, body: JSON.stringify(usableShipping) };

  it.each([
    ["an error status", { status: 500, body: "{}" }],
    ["text that is not JSON", { status: 200, body: "<html>" }],
    ["no rates", { status: 200, body: JSON.stringify({ currency: "USD", rates: [] }) }],
    [
      "another currency",
      { status: 200, body: JSON.stringify({ ...usableShipping, currency: "EUR" }) },
    ],
  ])("fails when shipping answers %s", async (_reason, reply) => {
    expect(await createQuoteAgainst({ "/shipping-rates": reply })).toEqual(rejected);
  });

  it.each([
    ["an error status", { status: 500, body: "{}" }],
    ["an unusable quote", { status: 200, body: "{}" }],
  ])("fails when insurance answers %s", async (_reason, reply) => {
    const replies = { "/shipping-rates": shipping, "/insurance-quotes": reply };

    expect(await createQuoteAgainst(replies)).toEqual(rejected);
  });

  it("fails when the provider is unreachable", async () => {
    const closed = await listenOnLoopback(createServer());
    await closed.close();
    const isolated = await startService({
      databaseUrl: database.url,
      providerBaseUrl: closed.url,
    });

    const answer = await postJson(`${isolated.url}/quotes`, validQuoteRequest);
    await isolated.stop();

    expect(answer.status).toBe(502);
  });
});
