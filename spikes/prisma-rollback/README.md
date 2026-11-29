# Spike S1: per-request rollback with Prisma

How can all database access of one HTTP request be forced into a transaction that is always rolled
back? This spike measures three answers against PostgreSQL 17 with Prisma 7.9.1 and
`@prisma/adapter-pg`. The results are in [FINDINGS.md](FINDINGS.md) and the decision in
[ADR-0015](../../docs/adr/0015-per-request-rollback.md).

## Run

Requires Docker and Node 22.22 or newer, which installing the workspace needs (ADR-0014).

```sh
pnpm install --frozen-lockfile
pnpm --filter spike-prisma-rollback start
```

It takes about one minute: it starts one PostgreSQL container, gives every cell of the matrix a
fresh database cloned from a template, runs the load and prints the report. It exits with 1 only if
the recommended approach persists a write that is not a documented residual one, fails a scenario
that is not a documented gap, or fails the load check.

`PERSISTED` means that rows or large objects differ, judged from an administrator connection after
every application session has ended. `RESIDUE` means that rows are identical but a sequence moved.
`FAIL` means that nothing persisted and the behaviour differs from what the scenario requires.

## Layout

| Path             | Content                                                       |
| ---------------- | ------------------------------------------------------------- |
| `src/approaches` | A (extension routing), B and C (pinned connection and guards) |
| `src/scenarios`  | One entry per row of the matrix                               |
| `src/service`    | The minimal service: write paths, outcome reader, HTTP server |
| `src/database`   | Container, templates and observations                         |
| `src/report`     | Scenario runner, load, transaction limit probes and tables    |
| `prisma`         | Synthetic schema, grants and the commit guard                 |

`pnpm --filter spike-prisma-rollback typecheck` type checks the spike, which is outside the
workspace lint, type check, tests and build. This is disposable code, not a draft of `sdk-node`.
