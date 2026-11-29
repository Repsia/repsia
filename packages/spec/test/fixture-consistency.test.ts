import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { JsonValue, OutboundCall } from "../src/index.ts";
import { validDocument } from "./support/documents.ts";
import { canonicalize, matchKeys } from "./support/reference-canonicalization.ts";

function contentHash(document: object): string {
  const canonical = canonicalize(document as unknown as JsonValue);
  return `sha256:${createHash("sha256").update(canonical).digest("hex")}`;
}

describe("quoting fixtures", () => {
  const capture = validDocument("capture-record", "quote-created");

  it("list the capture under its real content hash", () => {
    const [entry] = validDocument("snapshot-manifest", "quotes").records;

    expect(entry?.contentHash).toBe(contentHash(capture));
  });

  it("report the real configuration hash", () => {
    const { metadata } = validDocument("report", "changes-detected");

    expect(metadata.configHash).toBe(contentHash(validDocument("project-config", "quote-service")));
  });

  it("replay the recorded call under its match key", () => {
    const [attempt] = validDocument("replay-result", "head").outbound;

    expect([attempt?.matchKey]).toEqual(matchKeys(capture.outbound.map(toCallShape)));
  });
});

function toCallShape({ method, url, request }: OutboundCall) {
  return request.body === undefined ? { method, url } : { method, url, body: request.body };
}
