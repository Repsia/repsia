import { describe, expect, it } from "vitest";
import {
  environmentVariables,
  exitCodeByVerdict,
  exitCodes,
  limits,
  replaySides,
  shadowIdHeader,
  specVersion,
  validate,
} from "../src/index.ts";
import { readSchemaDocuments } from "../codegen/schema-documents.ts";
import { validDocument } from "./support/documents.ts";

function schemaValue(fileName: string, pointer: string): unknown {
  const document = readSchemaDocuments().find((candidate) => candidate.fileName === fileName);
  return pointer
    .split("/")
    .slice(1)
    .reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], document?.schema);
}

describe("constants", () => {
  it.each([
    ["bodyBytes", "common", "/$defs/JsonBody/properties/byteLength/maximum"],
    ["base64BodyCharacters", "common", "/$defs/Base64Body/properties/value/maxLength"],
    ["headers", "common", "/$defs/HeaderMap/maxProperties"],
    ["headerValues", "common", "/$defs/HeaderMap/additionalProperties/maxItems"],
    ["entities", "common", "/$defs/Outcome/properties/entities/maxItems"],
    ["outboundCalls", "capture-record", "/properties/outbound/maxItems"],
    ["events", "capture-record", "/properties/events/maxItems"],
    ["batchRecords", "ingest-batch", "/properties/records/maxItems"],
    ["snapshotRecords", "snapshot-manifest", "/properties/records/maxItems"],
    ["exampleShadowIds", "report", "/$defs/FieldChange/properties/exampleShadowIds/maxItems"],
  ] as const)("keeps %s equal to the schema", (limit, schema, pointer) => {
    expect(schemaValue(`${schema}.schema.json`, pointer)).toBe(limits[limit]);
  });

  it("declares as many JSON levels as the depth limit", () => {
    const definitions = schemaValue("json-value.schema.json", "/$defs") as object;
    const levels = Object.keys(definitions).filter((name) => name.startsWith("Depth"));

    expect(levels).toHaveLength(limits.jsonDepth);
  });

  it("lists the sides the schema accepts", () => {
    expect(schemaValue("common.schema.json", "/$defs/Side/enum")).toEqual(replaySides);
  });

  it("declares a version that documents accept", () => {
    const health = { ...validDocument("pool-health", "ok"), specVersion };

    expect(validate("pool-health", health).valid).toBe(true);
  });

  it("uses a lower case shadow id header", () => {
    expect(shadowIdHeader).toBe("x-shadow-id");
  });

  it("prefixes every environment variable once", () => {
    const names = Object.values(environmentVariables);

    expect(names.every((name) => /^REPSIA_[A-Z_]+$/.test(name))).toBe(true);
    expect(new Set(names).size).toBe(names.length);
  });

  it("maps every verdict to the documented exit code", () => {
    expect(exitCodes).toEqual({
      noUnexpectedChange: 0,
      changesDetected: 1,
      inconclusive: 2,
      usageOrConfigurationError: 3,
    });
    expect(exitCodeByVerdict).toEqual({
      pass: 0,
      "changes-detected": 1,
      inconclusive: 2,
      error: 3,
    });
  });
});
