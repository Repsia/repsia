import { describe, expect, it } from "vitest";
import { validate } from "../src/index.ts";
import {
  findConformanceFailures,
  loadInvalidFixtures,
  loadValidFixtures,
} from "../src/testing/index.ts";

describe("conformance kit", () => {
  it("passes the bundled validators", () => {
    expect(findConformanceFailures(validate)).toEqual([]);
  });

  it("reports every invalid document a permissive validator accepts", () => {
    const failures = findConformanceFailures(() => ({ valid: true }));

    expect(failures).toHaveLength(loadInvalidFixtures().length);
    expect(failures[0]).toMatch(/accepted an invalid document/);
  });

  it("reports rejected valid documents and rejections at the wrong place", () => {
    const failures = findConformanceFailures(() => ({
      valid: false,
      errors: [{ instancePath: "/elsewhere", keyword: "type" }],
    }));

    expect(failures).toHaveLength(loadValidFixtures().length + loadInvalidFixtures().length);
  });

  it("accepts a rejection from a validator that reports no error paths", () => {
    const failures = findConformanceFailures(() => ({ valid: false }));

    expect(failures).toHaveLength(loadValidFixtures().length);
  });
});
