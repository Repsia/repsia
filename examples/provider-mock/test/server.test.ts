import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProviderServer } from "../src/server.ts";

const shippingRequest = {
  destination: { countryCode: "US", postalCode: "94016" },
  recipient: { name: "Ada Example" },
  totalWeightGrams: 2500,
};

const insuranceRequest = {
  declaredValue: "200.00",
  currency: "USD",
  contact: { email: "ada@example.com" },
};

async function startServer(seed: string) {
  const server = createProviderServer({ seed });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${String(port)}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function post(url: string, body: unknown): Promise<{ status: number; body: unknown }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

describe("provider mock", () => {
  let first: Awaited<ReturnType<typeof startServer>>;
  let sameSeed: Awaited<ReturnType<typeof startServer>>;
  let otherSeed: Awaited<ReturnType<typeof startServer>>;

  beforeAll(async () => {
    [first, sameSeed, otherSeed] = await Promise.all([
      startServer("1"),
      startServer("1"),
      startServer("2"),
    ]);
  });

  afterAll(async () => {
    await Promise.all([first.close(), sameSeed.close(), otherSeed.close()]);
  });

  it("reports that it is healthy", async () => {
    const response = await fetch(`${first.url}/health`);

    expect(response.status).toBe(200);
  });

  it("quotes a ground and an express shipping rate", async () => {
    const response = await post(`${first.url}/shipping-rates`, shippingRequest);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      currency: "USD",
      rates: [
        {
          serviceLevel: "ground",
          amount: expect.stringMatching(/^\d+\.\d{2}$/) as string,
          estimatedDays: 5,
        },
        {
          serviceLevel: "express",
          amount: expect.stringMatching(/^\d+\.\d{2}$/) as string,
          estimatedDays: 2,
        },
      ],
    });
  });

  it("quotes insurance in the requested currency", async () => {
    const response = await post(`${first.url}/insurance-quotes`, insuranceRequest);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      currency: "USD",
      serviceLevel: "standard",
      amount: expect.stringMatching(/^\d+\.\d{2}$/) as string,
    });
  });

  it.each([
    ["/shipping-rates", shippingRequest],
    ["/insurance-quotes", insuranceRequest],
  ])("answers %s identically for the same seed and request", async (path, body) => {
    const answers = await Promise.all([
      post(`${first.url}${path}`, body),
      post(`${first.url}${path}`, body),
      post(`${sameSeed.url}${path}`, body),
    ]);

    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(1);
  });

  it("ignores the order of request properties", async () => {
    const reordered = {
      totalWeightGrams: 2500,
      recipient: { name: "Ada Example" },
      destination: { postalCode: "94016", countryCode: "US" },
    };

    const original = await post(`${first.url}/shipping-rates`, shippingRequest);
    const shuffled = await post(`${first.url}/shipping-rates`, reordered);

    expect(shuffled).toEqual(original);
  });

  it("derives different rates from different requests and seeds", async () => {
    const postalCodes = ["10001", "20002", "30003", "40004", "50005"];
    const ratesFor = async (url: string) =>
      JSON.stringify(
        await Promise.all(
          postalCodes.map((postalCode) =>
            post(`${url}/shipping-rates`, {
              ...shippingRequest,
              destination: { countryCode: "US", postalCode },
            }),
          ),
        ),
      );
    const fromFirstSeed = await ratesFor(first.url);

    expect(await ratesFor(otherSeed.url)).not.toBe(fromFirstSeed);
    expect(new Set(JSON.parse(fromFirstSeed).map(JSON.stringify)).size).toBeGreaterThan(1);
  });

  it.each([
    ["/shipping-rates", "not json"],
    ["/shipping-rates", { ...shippingRequest, totalWeightGrams: -1 }],
    ["/shipping-rates", { ...shippingRequest, destination: null }],
    ["/insurance-quotes", { ...insuranceRequest, declaredValue: "many" }],
    ["/insurance-quotes", []],
  ])("rejects an invalid request to %s", async (path, body) => {
    const response = await post(`${first.url}${path}`, body);

    expect(response).toEqual({ status: 400, body: { error: "invalid request" } });
  });

  it("rejects a body larger than its limit", async () => {
    const response = await post(`${first.url}/shipping-rates`, "x".repeat(70_000));

    expect(response.status).toBe(413);
  });

  it("does not know other routes", async () => {
    const response = await fetch(`${first.url}/unknown`);

    expect(response.status).toBe(404);
  });
});
