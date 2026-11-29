import { createHash } from "node:crypto";
import type { Body, JsonValue, MatchKey } from "../../src/index.ts";
import type { OutboundCallShape } from "../../src/testing/index.ts";

export function canonicalize(value: JsonValue): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(",")}]`;
  }
  if (typeof value === "object" && value !== null) {
    const members = Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalize(value[key] ?? null)}`);
    return `{${members.join(",")}}`;
  }
  return JSON.stringify(value);
}

export function matchKeys(calls: readonly OutboundCallShape[]): MatchKey[] {
  const seen = new Map<string, number>();
  return calls.map(({ method, url, body }) => {
    const key = { method, url: normalizeUrl(url), bodyHash: hashBody(body) };
    const identity = JSON.stringify(key);
    const ordinal = seen.get(identity) ?? 0;
    seen.set(identity, ordinal + 1);
    return { ...key, ordinal };
  });
}

function normalizeUrl(url: string): string {
  const parsed = new URL(url);
  const query = parsed.search
    .slice(1)
    .split("&")
    .filter((pair) => pair !== "")
    .sort((first, second) => compareCodeUnits(nameOf(first), nameOf(second)))
    .join("&");
  const base = `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
  return `${base}${query === "" ? "" : `?${query}`}`.replaceAll(/%[0-9a-f]{2}/gi, (escape) =>
    escape.toUpperCase(),
  );
}

function nameOf(pair: string): string {
  return pair.split("=", 1)[0] ?? "";
}

function compareCodeUnits(first: string, second: string): number {
  if (first === second) {
    return 0;
  }
  return first < second ? -1 : 1;
}

function hashBody(body: Body | undefined): string {
  return createHash("sha256").update(bodyBytes(body)).digest("hex");
}

function bodyBytes(body: Body | undefined): Buffer {
  if (body === undefined) {
    return Buffer.alloc(0);
  }
  if (body.encoding === "json") {
    return Buffer.from(canonicalize(body.value));
  }
  return Buffer.from(body.value, body.encoding === "base64" ? "base64" : "utf8");
}
