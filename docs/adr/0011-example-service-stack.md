# ADR-0011: Example service stack and shape

- Status: accepted
- Date: 2026-11-28
- Phase: F2

## Context

Later phases need one realistic application to capture from, replay against and diff. It must exercise
the first supported stack (assumption A4) and both common outbound HTTP client paths.

## Decision

- `examples/quote-service` uses NestJS 12 (ESM), Prisma 7.10 with `@prisma/adapter-pg`, PostgreSQL 17
  and zod 4 for input validation. `examples/provider-mock` uses only Node built-ins and runs its
  TypeScript directly.
- Shipping rates are requested with the global `fetch` and insurance rates with axios, one after the
  other. Both clients refuse redirects and time out.
- Reference data is read and the provider is called outside any transaction. The quote and its
  relations are written in one interactive `$transaction`, read back after it commits, and only then
  published.
- Modules are listed in `AppModule`, the Prisma client is built by one function and events go through
  an `EventPublisher` interface, so a later SDK module has one place to attach to.
- Files follow the NestJS suffix convention, such as `quotes.service.ts`, with kebab-case names.
- Quote rows use random UUIDs and the database clock, as real services do. Filtering that noise is the
  work of the diff.

## Consequences

- Prisma 7.10 issues concurrent queries on one connection when a query with relations runs inside an
  interactive transaction, which `pg` 8 deprecates and `pg` 9 will reject. The service reads the quote
  after the commit to avoid it. Spike S1 must expect it when it forces every access into one
  transaction.
- Prisma 8 is a release candidate; moving to it is a deliberate later change.
- The example stays outside the root build, lint and test runs. Its own workflow checks types, tests
  and the end-to-end flow on the Node version in `.nvmrc`.

## Alternatives considered

- **`class-validator`:** two packages instead of one, for no gain here.
- **Nested writes in one Prisma call:** shorter, but a transaction with several statements is the case
  the spikes need.
- **Opting the examples into the root runs:** every root command would need generated Prisma code and
  Docker.
