import { describe, expect, it } from "vitest";
import { readConfiguration } from "../../src/configuration.ts";
import { localDatabaseUrl } from "../../src/database/local-database-url.ts";

describe("configuration", () => {
  it("defaults to the local containers", () => {
    expect(readConfiguration({})).toEqual({
      databaseUrl: localDatabaseUrl,
      providerBaseUrl: "http://127.0.0.1:4010",
      port: 3000,
    });
  });

  it("reads the environment", () => {
    const configuration = readConfiguration({
      DATABASE_URL: "postgresql://localhost/other",
      PROVIDER_BASE_URL: "http://localhost:5000",
      PORT: "8080",
    });

    expect(configuration).toEqual({
      databaseUrl: "postgresql://localhost/other",
      providerBaseUrl: "http://localhost:5000",
      port: 8080,
    });
  });

  it.each([{ PORT: "web" }, { PROVIDER_BASE_URL: "not a url" }])("rejects %j", (environment) => {
    expect(() => readConfiguration(environment)).toThrow();
  });
});
