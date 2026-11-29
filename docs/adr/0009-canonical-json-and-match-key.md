# ADR-0009: Canonical JSON and the outbound match key

- Status: accepted
- Date: 2026-11-28
- Phase: F1

## Context

Hashes of records and bodies are computed by different components and, later, languages. Replay must
pick the right recorded response for a call, including repeated identical calls.

## Decision

Canonical JSON is RFC 8785, with decimals and large integers as strings. The match key is method,
normalised URL, body hash and an ordinal per key within one shadow id, as defined in
[canonical JSON](../spec/canonical-json.md). The specification ships test vectors, not an
implementation.

## Consequences

- Reordering independent calls does not break matching.
- A changed query or body is an unrecorded call, which is reported rather than answered with a
  response that belongs to a different request.
- Volatile values in a URL or body, and values changed by scrubbing, cause unrecorded calls. F6 and
  F5 may need rules to ignore parts of the key; that is a contract change.
- SDK and diff each need canonicalisation; the vectors keep them equal until a shared package is
  justified.

## Alternatives considered

- **Matching by sequence number:** one added call would shift every later response.
- **Including headers:** dates, trace ids and signatures would make almost nothing match.
- **A custom canonical form:** more to specify and test than an existing standard.
