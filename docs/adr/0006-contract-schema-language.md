# ADR-0006: JSON Schema as the contract's source of truth

- Status: accepted
- Date: 2026-11-28
- Phase: F1

## Context

The contract crosses processes and, later, languages. It also guards a boundary that receives
untrusted data, so its constraints must be reviewable and identical everywhere.

## Decision

JSON Schema 2020-12 files are the source of truth. `json-schema-to-typescript` generates the types
and Ajv generates standalone validators; both are committed, free of comments, and a test fails when
they are stale. The only runtime dependency is Ajv, for its small runtime helpers. Constraints use
patterns instead of `format`, which needs no plugin and behaves the same across validators.

## Consequences

- Other-language SDKs validate with the same files.
- Schemas are more verbose than TypeScript, and the generator is code we maintain.
- Generated types are looser than the schemas: patterns, limits and conditional requirements exist
  only at validation time, so data must be validated, not only typed.
- The generated validators are CommonJS-flavoured ESM that loads Ajv helpers with `createRequire`,
  so they need Node.

## Alternatives considered

- **Zod, exporting JSON Schema:** pleasant in TypeScript, but the portable schema becomes a lossy
  export of TypeScript code, and every consumer pays a runtime dependency.
- **TypeBox:** emits real JSON Schema, but the truth still lives in TypeScript.
- **Compiling schemas at runtime:** simpler build, but it evaluates generated code inside production
  services and costs start-up time.
- **Protocol Buffers:** compact, but cannot express the size and content constraints we rely on.
