import { describe, expect, it } from "vitest";
import {
  exitCodeByVerdict,
  replaySides,
  specVersion,
  validate,
  type CaptureRecord,
  type ContractName,
  type Contracts,
  type ReplayResult,
  type Report,
  type Side,
} from "../src/index.ts";
import { validDocument } from "./support/documents.ts";

const headCodeVersion = "9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b";
const startedAt = "2026-11-28T15:04:05.123Z";

function transmit<Name extends ContractName>(
  contract: Name,
  document: Contracts[Name],
): Contracts[Name] {
  const result = validate(contract, JSON.parse(JSON.stringify(document)));
  if (!result.valid) {
    throw new Error(JSON.stringify(result.errors));
  }
  return result.document;
}

function replayOf(record: CaptureRecord, side: Side): ReplayResult {
  const premium = side === "head" ? "371.25" : "412.50";
  return {
    specVersion,
    shadowId: record.shadowId,
    side,
    response: record.result.response,
    outcome: {
      entities: record.result.outcome.entities.map((entity) => ({
        ...entity,
        data: { ...entity.data, annualPremium: premium },
      })),
    },
    events: record.events,
    outbound: record.outbound.map(({ sequence, method, url, request }) => ({
      sequence,
      method,
      url,
      request,
      matchKey: { method, url, bodyHash: "c".repeat(64), ordinal: 0 },
    })),
    unrecordedOutbound: [],
    timings: { startedAt, durationMs: 12 },
  };
}

function reportOf(record: CaptureRecord, results: readonly ReplayResult[]): Report {
  const outcomes = new Set(results.map((result) => JSON.stringify(result.outcome)));
  const changed = outcomes.size > 1;
  return {
    specVersion,
    runId: "synthetic-run-0001",
    verdict: changed ? "changes-detected" : "pass",
    service: record.service,
    metadata: {
      snapshotId: "synthetic-snapshot-0001",
      configHash: `sha256:${"d".repeat(64)}`,
      baseCodeVersion: record.codeVersion,
      headCodeVersion,
      toolVersion: "0.0.0",
      startedAt,
      finishedAt: startedAt,
      requestCounts: { selected: 1, replayed: 1, failed: 0, unreliable: 0 },
    },
    endpoints: [
      {
        method: record.inbound.method,
        route: record.inbound.route,
        requestCount: 1,
        changes: [
          {
            target: "entities",
            entityType: "Quote",
            path: "/data/annualPremium",
            kind: "changed",
            count: 1,
            exampleShadowIds: [record.shadowId],
          },
        ],
      },
    ],
    unreliableRequests: [],
    unrecordedCalls: [],
    coverageGaps: [],
    truncated: false,
  };
}

describe("capture to report", () => {
  it("travels through every contract using only spec types and validators", () => {
    const record = transmit("capture-record", validDocument("capture-record", "quote-created"));
    const results = replaySides.map((side) => transmit("replay-result", replayOf(record, side)));
    const report = transmit("report", reportOf(record, results));

    expect(results.map((result) => result.side)).toEqual(["base", "baseNoise", "head"]);
    expect(report.endpoints[0]?.changes[0]?.exampleShadowIds).toEqual([record.shadowId]);
    expect(exitCodeByVerdict[report.verdict]).toBe(1);
  });
});
