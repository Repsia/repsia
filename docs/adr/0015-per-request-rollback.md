# ADR-0015: Per-request rollback in replay

- Status: accepted
- Date: 2026-11-28
- Phase: S1

## Context

Replay must run real database writes and keep none (threat TB3-2), let the outcome resolver read what
the request wrote, and fail closed. The code under test is not trusted and can open its own clients.
Spike S1 measured three approaches with Prisma 7.9.1 and `@prisma/adapter-pg` on PostgreSQL
([findings](../../spikes/prisma-rollback/FINDINGS.md)).

## Decision

`sdk-node` replay pins one connection per request below Prisma and adds two independent barriers.

1. **Pinned pool.** `PrismaPg` receives a `pg.Pool` whose entry points use the request scope from
   `AsyncLocalStorage`. Each request runs `BEGIN`, a transaction-local marker and a root savepoint,
   and ends with `ROLLBACK` and `pg_advisory_unlock_all()`. The app's transactions become savepoints
   and run one at a time; each standalone statement gets its own savepoint. Statements use the
   extended protocol. Transaction control is translated or refused and never forwarded. A missing or
   closed scope refuses the query, and a lost connection is never replaced.
2. **Client gate.** `pg.Client.prototype.query` refuses every client that the pinned pool did not
   create.
3. **Database guard.** Replay needs a disposable database where every table carries a
   `DEFERRABLE INITIALLY DEFERRED` constraint trigger that raises at commit, and a role that owns
   nothing and cannot truncate, create objects, create large objects or set sequences. The SDK
   verifies this before starting and refuses otherwise.

A refused statement, a refused client, a lost connection or a missing marker fails the request even
if the app catches the error. `findUnique` calls are released one request per event loop turn,
because Prisma merges calls of the same tick across requests.

### API sketch for `sdk-node` replay

Names are indicative and belong to F6. Types that cross a package boundary come from `@repsia/spec`:
`ReplayError` for failures and `OutcomeResolver`, which receives the request's client as its database
handle ([ADR-0008](0008-outcome-resolver-model.md)).

```ts
import type { ReplayDatabaseTarget, ReplayError } from "@repsia/spec";

export interface PinnedDatabaseOptions {
  readonly connection: PoolConfig;
  readonly allowlist: readonly ReplayDatabaseTarget[];
  readonly poolSize: number;
  readonly acquireTimeoutMs: number;
}

export interface ScopeRequest {
  readonly shadowId: string;
  readonly deadlineMs: number;
  readonly signal: AbortSignal;
}

export type ScopeResult<Value> =
  | { readonly status: "completed"; readonly value: Value }
  | { readonly status: "failed"; readonly error: ReplayError };

export interface PinnedDatabase {
  adapter(): PrismaPg;
  integrate<Client extends PrismaClientLike>(client: Client): Client;
  runInScope<Value>(
    request: ScopeRequest,
    handleAndResolveOutcome: () => Promise<Value>,
  ): Promise<ScopeResult<Value>>;
  close(): Promise<void>;
}

export declare function openPinnedDatabase(options: PinnedDatabaseOptions): Promise<PinnedDatabase>;
```

| What happened in the scope                          | `ReplayError.code`                    |
| --------------------------------------------------- | ------------------------------------- |
| Startup check or allowlist failed                   | `guard-failed`                        |
| Refused statement or client, or escaped transaction | `bypass-attempt`                      |
| Deadline passed                                     | `timeout`                             |
| The handler threw                                   | `service-error`                       |
| The resolver threw                                  | `outcome-resolver-failed`             |
| Lost connection or client disconnect                | `internal`, see the consequence below |

The service builds every client as `integrate(new PrismaClient({ adapter: database.adapter() }))`.
The handler and the outcome resolver run inside the same `runInScope`, so the resolver reads before
the rollback. `openPinnedDatabase` checks the allowlist and runs the guard check, asserts that the
adapter really uses the pinned pool (`PrismaPg` silently builds its own when it does not recognise
the object) and installs the gate.

### How a write could still persist, and how it is detected

| Failure mode                                                                                      | Prevented by                  | Detected by                                                   | Measured         |
| ------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------- | ---------------- |
| Raw or multi-statement transaction control on the pinned connection                               | classifier, extended protocol | refusal recorded; request fails                               | yes              |
| A control statement that the classifier misses reaches the server                                 | database guard                | marker or root savepoint missing at close; request fails      | yes              |
| Query with no scope, or after the scope closed                                                    | pinned pool                   | the query rejects; not part of any result once closed         | yes              |
| Second client or raw `pg.Client` from the same `pg` copy                                          | gate, database guard          | refusal recorded; request fails                               | yes              |
| Second `pg` copy, other driver or subprocess, with the replay role                                | database guard                | SQLSTATE `RP001` or permission error, seen by the caller only | simulated        |
| Owner or superuser credential reachable by the service: `TRUNCATE`, DDL, disabling triggers       | **nothing in the SDK**        | row counts and schema compared around the run, by the runner  | yes (`TRUNCATE`) |
| Connection to another database or server                                                          | **nothing in the SDK**        | host allowlist (F6) and denied egress (S2)                    | no               |
| Replay database without the guard, or role with too many privileges                               | startup check                 | replay refuses to start                                       | yes              |
| Table or privilege changed after startup                                                          | needs an owner credential     | repeat the startup check when the run ends                    | no               |
| Sequences, `NOTIFY`, `dblink`, logical messages, password change, functions with external effects | **partly or not at all**      | not detected; require a disposable database                   | sequences only   |

## Consequences

- No write of the matrix persisted in the recommended approach, except `TRUNCATE` with an owner
  credential. The runner (F7) must give the service only the replay role's credential.
- The replay database must be disposable and prepared: the guard is installed after seeding and
  migrations, by an administrator, and it blocks them afterwards.
- The service needs one integration point for adapter and client. A service that skips it fails
  closed, but loses the `findUnique` isolation if it shares only the adapter.
- A refusal by the database guard does not mark the request unless the app propagates the error.
  The runner should treat `RP001` in the database log as an invalid run.
- Replay differs from production where it relies on commit: deferred constraints, isolation levels,
  independent nested transactions and lock contention between requests. Reports must be able to call
  a request inconclusive.
- Generated ids and timestamps need noise rules (S5, F5).
- The contract has no code for a lost database connection or a client disconnect, no field for
  dropped isolation levels and no setting for pool size or acquisition timeout. F6 decides whether to
  extend `@repsia/spec`.
- Revisit on any Prisma or `pg` upgrade by running the spike, since the design depends on how the
  adapter calls the pool and on Prisma's batching.

## Alternatives considered

- **Extension routing to one interactive transaction (A):** raw `COMMIT` and multi-statement SQL
  committed whole requests, it cannot see other clients, the 5 s and 2 s Prisma defaults bound the
  request, and replacing `$transaction` loses its options and breaks parallel transactions.
- **Pinned pool alone (B):** simple and needs no database changes, but a second client, a raw
  `pg.Client` or another driver commits.
- **Commit guard alone:** stops commits, but offers no read of the request's own writes across
  statements and turns every write into an error.
- **Wrapping the Prisma driver adapter instead of the pool:** types transactions explicitly, but has
  the same coverage as B and ties the SDK to an interface internal to Prisma. Not built.
- **A database cloned per request:** keeps full commit semantics, but costs a database creation for
  each request and each build, and writes would persist in the clone. Not measured per request.
