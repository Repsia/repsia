# ADR-0010: A bounded, closed contract

- Status: accepted
- Date: 2026-11-28
- Phase: F1

## Context

Captures are untrusted, come from production and are processed by a pool, a runner and eventually a
language model. Unbounded or unexpected content is both a denial of service and a leak risk.

## Decision

Every object is closed except the reserved `extensions` map. Strings, arrays, objects and bodies are
bounded in the schemas. JSON depth is bounded by declaring each level in `json-value.schema.json`,
which is plain JSON Schema. Credential header names are rejected by a pattern spelled with character
classes, so that it ignores case in any validator. Validators neither coerce, default nor remove
anything, stop at the first violation and report no values. Limits that a schema cannot measure,
real bytes above all, are exported constants that the SDK and the pool enforce.

## Consequences

- Additive changes need a new minor version while the contract is on 0.x.
- The depth declaration is repetitive and makes the generated validators larger.
- Large legitimate bodies are dropped by capture rather than truncated silently.
- The bounds multiply, so a document can satisfy every one of them and still exceed the record byte
  limit; the pool must bound decompression and size before parsing.

## Alternatives considered

- **A custom validator keyword for depth or bytes:** other languages would have to reimplement it.
- **Checking in code only:** the constraint would not travel with the schema.
- **Open objects:** forward compatible, but they accept unscrubbed fields silently.
