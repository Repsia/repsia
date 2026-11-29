# ADR-0012: Example configuration and local credentials

- Status: accepted
- Date: 2026-11-28
- Phase: F2

## Context

The repository names environment variables `REPSIA_*`. The example service plays a user's own
application, in which that prefix will mean settings of the Repsia SDK. The quickstart must also work
without any environment file, which the repository forbids committing.

## Decision

The examples use conventional names: `DATABASE_URL`, `PORT`, `PROVIDER_BASE_URL`, `HOST` and
`PROVIDER_MOCK_SEED`. Their defaults point at the compose containers, whose credentials are written in
`compose.yaml` and in one source file, named `local-only-password` and declared as not secret.
Container ports bind to loopback and the database is kept in memory.

Commands that write reference data or reset the database refuse a connection string whose host is not
loopback, or that overrides the host through a query parameter.

## Consequences

- A developer with `DATABASE_URL` exported for another project gets a refusal from `db:reset` only if
  that database is remote. A different local database would be erased.
- The service itself falls back to the local database when `DATABASE_URL` is unset. A real service
  should fail instead.

## Alternatives considered

- **`REPSIA_EXAMPLE_*` names:** blurs the line between the tool's settings and the application's, which
  replay guards will depend on.
- **A committed `.env.example` that users copy:** one more manual step in the quickstart.
