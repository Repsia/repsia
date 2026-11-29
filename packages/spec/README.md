# @repsia/spec

The versioned contract between the Repsia SDK, pool, runner, diff and report: JSON Schemas,
generated types and validators, the pool OpenAPI document, constants, interfaces, synthetic
fixtures and a conformance kit (`@repsia/spec/testing`).

Read the [specification](../../docs/spec/overview.md).

| Command                                   | Purpose                            |
| ----------------------------------------- | ---------------------------------- |
| `pnpm --filter @repsia/spec generate`     | Regenerate types and validators    |
| `pnpm --filter @repsia/spec test`         | Check fixtures, limits and vectors |
| `pnpm --filter @repsia/spec lint:openapi` | Lint the pool API                  |
