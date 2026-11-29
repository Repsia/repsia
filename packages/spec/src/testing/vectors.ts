import type { Body, MatchKey } from "../types/contracts.ts";
import { readFixtureJson } from "./fixtures.ts";

export interface CanonicalJsonVector {
  readonly name: string;
  readonly json: string;
  readonly canonical: string;
}

export interface OutboundCallShape {
  readonly method: string;
  readonly url: string;
  readonly body?: Body;
}

export interface MatchKeyVector {
  readonly name: string;
  readonly calls: readonly OutboundCallShape[];
  readonly keys: readonly MatchKey[];
}

export function loadCanonicalJsonVectors(): CanonicalJsonVector[] {
  return readFixtureJson("vectors/canonical-json.json") as CanonicalJsonVector[];
}

export function loadMatchKeyVectors(): MatchKeyVector[] {
  return readFixtureJson("vectors/match-key.json") as MatchKeyVector[];
}
