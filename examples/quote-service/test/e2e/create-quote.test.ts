import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readConfiguration } from "../../src/configuration.ts";
import { createPrismaClient } from "../../src/database/create-prisma-client.ts";
import { quoteRelations } from "../../src/quotes/quote.repository.ts";
import { postJson } from "../support/http-client.ts";
import { validQuoteRequest } from "../support/quote-request.ts";
import { startService } from "../support/running-service.ts";

const configuration = readConfiguration(process.env);
const prisma = createPrismaClient(configuration.databaseUrl);
let service: Awaited<ReturnType<typeof startService>>;

beforeAll(async () => {
  service = await startService(configuration);
});

afterAll(async () => {
  await service.stop();
  await prisma.$disconnect();
});

const money = (amount: string) => expect.toSatisfy((value) => String(value) === amount) as unknown;

describe("creating a quote against the local containers", () => {
  it("persists the quote with all its relations and publishes one event", async () => {
    const created = await postJson(`${service.url}/quotes`, validQuoteRequest);
    expect(created.status).toBe(201);
    const { id } = created.body as { id: string };

    const stored = await prisma.quote.findUniqueOrThrow({
      where: { id },
      include: quoteRelations,
    });

    const child = { id: expect.any(String) as string, quoteId: id };
    expect(stored).toEqual({
      id,
      createdAt: expect.any(Date) as Date,
      customerName: "Ada Example",
      customerEmail: "ada@example.com",
      customerPhone: "+1-202-555-0143",
      cardLastFour: "7897",
      destinationCountry: "CA",
      destinationPostalCode: "H2Y 1C6",
      currency: "USD",
      subtotal: money("56.5"),
      discountTotal: money("1.63"),
      feeTotal: money("9.5"),
      shippingTotal: money("11.31"),
      insuranceTotal: money("1.39"),
      taxTotal: money("5.31"),
      total: money("82.38"),
      items: [
        {
          ...child,
          position: 1,
          sku: "CABLE-USB",
          quantity: 10,
          unitPrice: money("3.25"),
          discount: money("1.63"),
          lineTotal: money("30.87"),
        },
        {
          ...child,
          position: 2,
          sku: "WIDGET-L",
          quantity: 2,
          unitPrice: money("12"),
          discount: money("0"),
          lineTotal: money("24"),
        },
      ],
      fees: [
        { ...child, code: "DEST-CA", description: "Delivery to Canada", amount: money("7") },
        { ...child, code: "HANDLING", description: "Handling", amount: money("2.5") },
      ],
      rates: [
        {
          ...child,
          kind: "SHIPPING",
          serviceLevel: "express",
          amount: money("23.96"),
          estimatedDays: 2,
          selected: false,
        },
        {
          ...child,
          kind: "SHIPPING",
          serviceLevel: "ground",
          amount: money("11.31"),
          estimatedDays: 5,
          selected: true,
        },
        {
          ...child,
          kind: "INSURANCE",
          serviceLevel: "standard",
          amount: money("1.39"),
          estimatedDays: null,
          selected: true,
        },
      ],
    });
    expect(service.events.publishedEvents()).toEqual([
      { type: "quote.created", quoteId: id, currency: "USD", total: "82.38" },
    ]);
  });
});
