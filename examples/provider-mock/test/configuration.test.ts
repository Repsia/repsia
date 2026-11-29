import { describe, expect, it } from "vitest";
import { readProviderConfiguration } from "../src/configuration.ts";

describe("provider mock configuration", () => {
  it("listens on the loopback interface with a fixed seed by default", () => {
    expect(readProviderConfiguration({})).toEqual({ host: "127.0.0.1", port: 4010, seed: "1" });
  });

  it("reads the host, port and seed from the environment", () => {
    const environment = { HOST: "0.0.0.0", PORT: "4999", PROVIDER_MOCK_SEED: "42" };

    expect(readProviderConfiguration(environment)).toEqual({
      host: "0.0.0.0",
      port: 4999,
      seed: "42",
    });
  });

  it.each(["", "abc", "70000", "-1"])("rejects the port %j", (port) => {
    expect(() => readProviderConfiguration({ PORT: port })).toThrow("PORT");
  });
});
