import { describe, expect, it } from "vitest";
import {
  credentialHeaderNames,
  validate,
  type ContractName,
  type HeaderMap,
} from "../src/index.ts";
import { validDocument } from "./support/documents.ts";

interface HeaderLocation {
  readonly contract: ContractName;
  readonly instancePath: string;
  readonly documentWith: (headers: HeaderMap) => unknown;
}

function captureLocation(
  instancePath: string,
  select: (record: ReturnType<typeof capture>) => { headers: HeaderMap },
): HeaderLocation {
  return {
    contract: "capture-record",
    instancePath,
    documentWith: (headers) => {
      const record = capture();
      select(record).headers = headers;
      return record;
    },
  };
}

function replayLocation(
  instancePath: string,
  select: (result: ReturnType<typeof replay>) => { headers: HeaderMap },
): HeaderLocation {
  return {
    contract: "replay-result",
    instancePath,
    documentWith: (headers) => {
      const result = replay();
      select(result).headers = headers;
      return result;
    },
  };
}

function capture() {
  return validDocument("capture-record", "quote-created");
}

function replay() {
  const result = validDocument("replay-result", "head");
  result.unrecordedOutbound = structuredClone(result.outbound);
  return result;
}

function first<Item>(items: Item[]): Item {
  const [item] = items;
  if (item === undefined) {
    throw new Error("The fixture has no item to change");
  }
  return item;
}

const locations: HeaderLocation[] = [
  captureLocation("/inbound/headers", (record) => record.inbound),
  captureLocation("/outbound/0/request/headers", (record) => first(record.outbound).request),
  captureLocation("/outbound/0/response/headers", (record) => first(record.outbound).response),
  captureLocation("/result/response/headers", (record) => record.result.response),
  replayLocation("/response/headers", (result) => result.response ?? { headers: {} }),
  replayLocation("/outbound/0/request/headers", (result) => first(result.outbound).request),
  replayLocation(
    "/unrecordedOutbound/0/request/headers",
    (result) => first(result.unrecordedOutbound).request,
  ),
];

function casings(name: string): string[] {
  const titleCase = name.replaceAll(/(^|-)([a-z])/g, (match) => match.toUpperCase());
  const alternating = name.replaceAll(/./g, (letter: string, index: number) =>
    index % 2 === 0 ? letter.toUpperCase() : letter,
  );
  return [name, name.toUpperCase(), titleCase, alternating];
}

describe("credential headers", () => {
  it("names the four credential headers", () => {
    expect(credentialHeaderNames).toEqual([
      "authorization",
      "cookie",
      "set-cookie",
      "proxy-authorization",
    ]);
  });

  it.each(locations)(
    "are rejected in any casing at $contract $instancePath",
    ({ contract, instancePath, documentWith }) => {
      for (const header of credentialHeaderNames.flatMap(casings)) {
        const result = validate(contract, documentWith({ [header]: ["synthetic"] }));

        expect(result.valid ? [] : result.errors, header).toContainEqual(
          expect.objectContaining({ instancePath, keyword: "propertyNames" }),
        );
      }
    },
  );

  it.each(locations)(
    "do not block similar names at $contract $instancePath",
    ({ contract, documentWith }) => {
      const headers = { "x-authorization-scheme": ["synthetic"], "cookie-policy": ["synthetic"] };

      expect(validate(contract, documentWith(headers)).valid).toBe(true);
    },
  );

  it("rejects upper case header names so that comparisons stay canonical", () => {
    const record = capture();
    record.inbound.headers = { Accept: ["text/plain"] };

    expect(validate("capture-record", record).valid).toBe(false);
  });

  it("never echoes captured values in validation errors", () => {
    const record = capture();
    record.inbound.headers = { authorization: ["synthetic-secret-value"] };

    expect(JSON.stringify(validate("capture-record", record))).not.toContain(
      "synthetic-secret-value",
    );
  });
});
