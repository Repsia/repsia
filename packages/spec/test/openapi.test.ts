import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { limits, tokenScopes } from "../src/index.ts";

type Node = Record<string, unknown>;

interface Operation {
  readonly name: string;
  readonly security: unknown;
  readonly responses: object;
}

const location = new URL("../openapi/pool.v0.yaml", import.meta.url);

function readDocument(): Node {
  return parse(readFileSync(location, "utf8")) as Node;
}

function operations(): Operation[] {
  const paths = readDocument()["paths"] as Record<string, Record<string, Node>>;
  return Object.entries(paths).flatMap(([path, methods]) =>
    Object.entries(methods)
      .filter(([method]) => method === "get" || method === "post")
      .map(([method, operation]) => ({
        name: `${method.toUpperCase()} ${path}`,
        security: operation["security"],
        responses: operation["responses"] as object,
      })),
  );
}

function references(node: unknown): string[] {
  if (typeof node !== "object" || node === null) {
    return [];
  }
  return Object.entries(node).flatMap(([key, value]) =>
    key === "$ref" ? [String(value)] : references(value),
  );
}

const ingest = [{ ingestToken: [] }];
const read = [{ readToken: [] }];

describe("pool API", () => {
  it("is an OpenAPI 3.1 document", () => {
    expect(readDocument()["openapi"]).toMatch(/^3\.1\./);
  });

  it("requires exactly one token scope on every route but health", () => {
    expect(Object.fromEntries(operations().map(({ name, security }) => [name, security]))).toEqual({
      "GET /v0/health": [],
      "POST /v0/batches": ingest,
      "POST /v0/snapshots": read,
      "GET /v0/snapshots/{snapshotId}": read,
      "GET /v0/snapshots/{snapshotId}/download": read,
    });
  });

  it("declares one bearer scheme per token scope", () => {
    const components = readDocument()["components"] as Record<string, Record<string, Node>>;
    const schemes = components["securitySchemes"] ?? {};

    expect(Object.keys(schemes)).toEqual(tokenScopes.map((scope) => `${scope}Token`));
    expect(Object.values(schemes).map((scheme) => scheme["scheme"])).toEqual(["bearer", "bearer"]);
  });

  it("takes every body from a schema file that exists", () => {
    const external = references(readDocument()).filter((reference) => !reference.startsWith("#"));

    expect(external.length).toBeGreaterThan(0);
    for (const reference of external) {
      expect(existsSync(new URL(reference, location)), reference).toBe(true);
    }
  });

  it("states the batch byte limit", () => {
    expect(readFileSync(location, "utf8")).toContain(String(limits.batchBytes));
  });

  it("lets every route report an internal failure and unavailability", () => {
    for (const { name, responses } of operations()) {
      expect(Object.keys(responses), name).toEqual(expect.arrayContaining(["500", "503"]));
    }
  });
});
