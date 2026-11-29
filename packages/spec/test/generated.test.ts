import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildGeneratedFiles } from "../codegen/generated-files.ts";
import { contractName, readSchemaDocuments } from "../codegen/schema-documents.ts";
import { contractNames } from "../src/index.ts";

describe("generated code", () => {
  it("matches what the schemas generate", async () => {
    for (const { location, content } of await buildGeneratedFiles()) {
      expect(readFileSync(location, "utf8"), location.pathname).toBe(content);
    }
  });

  it("offers a validator for every titled schema", () => {
    const titled = readSchemaDocuments()
      .filter(({ schema }) => typeof schema["title"] === "string")
      .map(({ fileName }) => contractName(fileName));

    expect([...contractNames].sort()).toEqual(titled);
  });
});
