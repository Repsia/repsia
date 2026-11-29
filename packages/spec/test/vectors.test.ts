import { describe, expect, it } from "vitest";
import type { JsonValue } from "../src/index.ts";
import { loadCanonicalJsonVectors, loadMatchKeyVectors } from "../src/testing/index.ts";
import { canonicalize, matchKeys } from "./support/reference-canonicalization.ts";

describe("canonical JSON vectors", () => {
  it.each(loadCanonicalJsonVectors())("$name", ({ json, canonical }) => {
    expect(canonicalize(JSON.parse(json) as JsonValue)).toBe(canonical);
  });
});

describe("match key vectors", () => {
  it.each(loadMatchKeyVectors())("$name", ({ calls, keys }) => {
    expect(matchKeys(calls)).toEqual(keys);
  });
});
