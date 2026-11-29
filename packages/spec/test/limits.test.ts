import { describe, expect, it } from "vitest";
import { limits, validate, type CaptureRecord, type JsonValue } from "../src/index.ts";
import { validDocument } from "./support/documents.ts";

function nested(containers: number): JsonValue {
  return containers === 0 ? "leaf" : [nested(containers - 1)];
}

function repeat<Item>(item: Item, count: number): Item[] {
  return Array.from({ length: count }, () => structuredClone(item));
}

function captureWith(change: (record: CaptureRecord) => void): boolean {
  const record = validDocument("capture-record", "quote-created");
  change(record);
  return validate("capture-record", record).valid;
}

const jsonSlots: [string, (record: CaptureRecord, value: JsonValue) => void, number][] = [
  [
    "inbound JSON body",
    (record, value) => {
      record.inbound.body = { encoding: "json", byteLength: 1, value };
    },
    limits.jsonDepth,
  ],
  [
    "event payload",
    (record, value) => {
      record.events = [{ name: "quote.created", payload: value }];
    },
    limits.jsonDepth,
  ],
  [
    "entity data",
    (record, value) => {
      record.result.outcome.entities = [{ type: "Quote", key: "quote-0001", data: { value } }];
    },
    limits.jsonDepth - 1,
  ],
  [
    "extensions",
    (record, value) => {
      record.extensions = { "vendor.note": value };
    },
    limits.jsonDepth,
  ],
];

describe("size limits", () => {
  it.each(jsonSlots)("bounds the depth of the %s", (_, place, allowed) => {
    expect(
      captureWith((record) => {
        place(record, nested(allowed));
      }),
    ).toBe(true);
    expect(
      captureWith((record) => {
        place(record, nested(allowed + 1));
      }),
    ).toBe(false);
  });

  it.each(["outbound", "events"] as const)("bounds the number of %s", (property) => {
    const fill = (count: number) =>
      captureWith((record) => {
        Object.assign(record, { [property]: repeat(record[property][0], count) });
      });

    expect(fill(limits[property === "outbound" ? "outboundCalls" : "events"])).toBe(true);
    expect(fill(limits[property === "outbound" ? "outboundCalls" : "events"] + 1)).toBe(false);
  });

  it("bounds the number of entities", () => {
    const fill = (count: number) =>
      captureWith((record) => {
        record.result.outcome.entities = repeat(
          { type: "Quote", key: "quote-0001", data: {} },
          count,
        );
      });

    expect(fill(limits.entities)).toBe(true);
    expect(fill(limits.entities + 1)).toBe(false);
  });

  it("bounds the number of headers", () => {
    const fill = (count: number) =>
      captureWith((record) => {
        record.inbound.headers = Object.fromEntries(
          Array.from({ length: count }, (_, index) => [`x-header-${String(index)}`, []]),
        );
      });

    expect(fill(limits.headers)).toBe(true);
    expect(fill(limits.headers + 1)).toBe(false);
  });

  it.each(["text", "base64"] as const)("bounds the length of a %s body", (encoding) => {
    const maximum = encoding === "text" ? limits.bodyBytes : limits.base64BodyCharacters;
    const fill = (length: number) =>
      captureWith((record) => {
        record.inbound.body = { encoding, byteLength: 1, value: "A".repeat(length) };
      });

    expect(fill(maximum)).toBe(true);
    expect(fill(maximum + 1)).toBe(false);
  });

  it("bounds the declared bytes of every body encoding", () => {
    const fill = (byteLength: number) =>
      captureWith((record) => {
        record.inbound.body = { encoding: "json", byteLength, value: {} };
      });

    expect(fill(limits.bodyBytes)).toBe(true);
    expect(fill(limits.bodyBytes + 1)).toBe(false);
  });

  it("bounds the records of a batch", () => {
    const batch = validDocument("ingest-batch", "single-record");
    batch.records = repeat(validDocument("capture-record", "minimal"), limits.batchRecords + 1);

    expect(validate("ingest-batch", batch).valid).toBe(false);
  });

  it("bounds the records of a snapshot", () => {
    const manifest = validDocument("snapshot-manifest", "quotes");
    manifest.records = repeat(
      { shadowId: "synthetic-shadow-0001", contentHash: `sha256:${"a".repeat(64)}` },
      limits.snapshotRecords + 1,
    );

    expect(validate("snapshot-manifest", manifest).valid).toBe(false);
  });
});
