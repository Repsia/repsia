import { describe, expect, it } from "vitest";
import { contractNames, validate } from "../src/index.ts";
import { loadInvalidFixtures, loadValidFixtures } from "../src/testing/index.ts";

const validFixtures = loadValidFixtures();
const invalidFixtures = loadInvalidFixtures();

describe("fixtures", () => {
  it.each(contractNames)("covers %s with valid and invalid documents", (contract) => {
    expect(validFixtures.some((fixture) => fixture.contract === contract)).toBe(true);
    expect(invalidFixtures.some((fixture) => fixture.contract === contract)).toBe(true);
  });

  it.each(validFixtures)("accepts $contract/$name", ({ contract, document }) => {
    expect(validate(contract, document)).toEqual({ valid: true, document });
  });

  it.each(invalidFixtures)(
    "rejects $contract/$name at the expected path",
    ({ contract, document, expected }) => {
      const result = validate(contract, document);

      expect(result.valid).toBe(false);
      expect(result.valid ? [] : result.errors).toContainEqual(expect.objectContaining(expected));
    },
  );
});
