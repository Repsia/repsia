# S1 findings: per-request rollback with Prisma

Measured on 2026-11-28 with Prisma 7.9.1, `@prisma/adapter-pg` 7.9.1, `pg` 8.23.1 and PostgreSQL
17.11. The matrix was identical on Node 22.23.5, 24.19.0 and 26.13.1. Reproduce with
`pnpm --filter spike-prisma-rollback start`.

| Id  | Approach                                                                                         |
| --- | ------------------------------------------------------------------------------------------------ |
| A   | Prisma Client extension and `AsyncLocalStorage` routing every query to one interactive `tx`      |
| B   | `pg.Pool` given to `PrismaPg`, one pinned connection per request, app transactions as savepoints |
| C   | B, plus a `pg.Client` gate, a deferred commit guard in the database and `findUnique` isolation   |

## 1. Writes that persisted (blockers)

### In the recommended approach, C

| Scenario                   | What persisted                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| `invisible-owner-truncate` | `TRUNCATE` sent with an owner or superuser credential through a driver the JavaScript layer cannot see |

No in-process mechanism or row trigger can stop this. The replay process must never hold such a
credential, and it must not reach any other database. Both belong to the runner (F7), egress control
(S2) and the startup guards (F6).

### In the rejected approaches

| Scenario                                                 | A         | B         |
| -------------------------------------------------------- | --------- | --------- |
| Raw `COMMIT`, alone, after `INSERT;` or behind `; /* */` | persisted | refused   |
| Raw `COMMIT` inside the app's interactive transaction    | persisted | refused   |
| Second `PrismaClient` with its own adapter               | persisted | persisted |
| The app's own `pg.Client`                                | persisted | persisted |
| A second driver: `INSERT`, `TRUNCATE`, large object      | persisted | persisted |
| A second driver with an owner credential: `TRUNCATE`     | persisted | persisted |

After a raw `COMMIT` in A, the rest of the request ran in autocommit, so the whole request persisted.
A filter on raw SQL could narrow A's first two rows, but a Prisma extension never sees the other
four.

## 2. Answers

### Is every query path captured?

Inside one `PrismaClient`, nested writes, interactive and batch `$transaction` (also with one query),
nested transactions with partial rollback, `$queryRaw` and `$executeRaw` were captured by all three.

A second `PrismaClient` is captured only if it is built through the same integration point (the
shared pool in B and C, the same extension in A). One built independently writes for real in A and B.
C refuses it and fails the request.

Four traps that a naive implementation falls into:

1. **Lazy promises.** A handler that returns a `PrismaPromise` without awaiting it runs the query
   after `AsyncLocalStorage.run` has returned, outside the scope. The scope must await the handler
   inside `run`. The first version of this spike refused those queries; one that lets unscoped
   queries pass would have committed them.
2. **`findUnique` batching.** Prisma merges `findUnique` calls of the same tick and runs the batch
   in the context of the first one. In B, 1 of 10 concurrent requests could read its own order. C
   releases the `findUnique` calls of one request per event loop turn and reads 10 of 10. It does so
   with a query extension, so a client built without the integration point is not covered.
3. **Multiple statements.** A query without parameters uses the simple protocol, which accepts
   `INSERT ...; COMMIT`. Forcing the extended protocol limits every call to one command.
4. **Failed statements.** In PostgreSQL a failed statement aborts the transaction, while production
   autocommit carries on. Without a savepoint per statement, a request that catches a unique
   violation breaks (A: `caught-violation`).

### Can the entity and its relations be read before rollback?

Yes, in all three. In the load run every request, including those that then threw, read its own order
with `status=confirmed`, two lines, two audit entries and its customer. Concurrent requests do not
see each other's writes (`request-isolation`). B loses this for concurrent `findUnique` calls, as
described above.

### 100 concurrent requests and pool sizing

Each request writes through a nested create, an interactive transaction, a batch and raw SQL, waits
20 ms, and every fourth request then throws. All runs of all approaches returned 100 of 100 expected
results, with identical row counts and content hashes before and after. Wall time of one run of C:

| Pool size                | Wall ms | p50 ms | p95 ms |
| ------------------------ | ------- | ------ | ------ |
| 5                        | 656     | 340    | 626    |
| 10                       | 369     | 183    | 368    |
| 25                       | 204     | 109    | 203    |
| 50                       | 155     | 95     | 154    |
| 90                       | 174     | 157    | 171    |
| 10, all updating one row | 2786    | 1395   | 2628   |

Numbers from one laptop vary between runs by tens of percent; read them as a shape. The three
approaches did not differ beyond that variation.

- A request holds one connection from start to rollback, so the pool size is the number of requests
  in flight. Waiting for a connection is queueing, not failure, in B and C.
- Beyond about 25 connections this single process gained little. Start with a pool of 10 to 25.
- All pools that share a server (`base`, a second `base`, `head`) must fit in `max_connections`
  minus the reserved ones.
- Row locks last until rollback. Requests that update the same row run one after another (100
  requests of 20 ms each took 2.8 s), and a second insert of the same unique key waits for the first
  request to end and then succeeds, where production returns a violation. Deadlocks between such
  requests were not exercised.
- In B and C a second independent `$transaction` opened while one is open in the same request waits
  for the first and fails after `maxWait` (2 s). A runs it as a savepoint.

### Interactive transaction timeout limits

| Probe                                                  | Result                                           |
| ------------------------------------------------------ | ------------------------------------------------ |
| 5.5 s with default options                             | rejected (default `timeout` is 5 s)              |
| 5.5 s with `timeout: 15000`                            | accepted                                         |
| `timeout: 2**31`                                       | rejected at once: Node turns the timer into 1 ms |
| Waiting 2.9 s for the only connection, default options | rejected (default `maxWait` is 2 s)              |

A lives inside one Prisma interactive transaction, so these limits apply to the whole request and
must be raised. A also ignores the options of the app's own transactions, because it replaces
`$transaction` (`prisma-timeout`). B and C open the outer transaction with plain `BEGIN`, so no
Prisma limit applies to the request, and the app's own timeouts keep working. The request is bounded
by a deadline plus `statement_timeout` and `idle_in_transaction_session_timeout`. The deadline starts
once the connection is acquired; waiting for it is unbounded in this spike.

### What survives rollback and becomes noise?

| Effect                                                                                                                           | Observed                                    | Treatment                                               |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------- |
| Sequence values                                                                                                                  | 100 requests consumed 200 `order_lines` ids | Noise rule for generated ids; cannot be prevented       |
| `setval`                                                                                                                         | moves the sequence in A and B               | C: role without `UPDATE` on sequences                   |
| Session advisory lock                                                                                                            | held after the request in A                 | B and C: `pg_advisory_unlock_all()` after rollback      |
| Large object from a second driver                                                                                                | persisted in A and B                        | C: `EXECUTE` on the creating functions revoked          |
| `NOTIFY`, non-transactional logical messages, `dblink`, password change through a second driver, functions with external effects | not measured                                | Documented limit; disposable database and denied egress |

Not measured, expected from PostgreSQL: generated ids differ between `base` and `head` runs,
`now()` is frozen for the whole request, and rolled-back rows leave dead tuples behind.

### Throw, timeout, disconnect

| Event                             | Result in B and C                            |
| --------------------------------- | -------------------------------------------- |
| Handler throws                    | rolled back, run failed                      |
| Handler passes the deadline       | rolled back, run failed, later write refused |
| Statement hangs                   | cut at the deadline by `statement_timeout`   |
| Client disconnects                | rolled back, run failed, later write refused |
| Server terminates the connection  | never reconnected, run failed                |
| Process receives `SIGKILL`        | PostgreSQL rolls back                        |
| Floating write after the response | refused                                      |

A matched these once it set `statement_timeout` and checked the connection before rolling back.

### Which approach fails closed?

Only C. A and B refuse unscoped queries, but both let a second client, a raw `pg.Client` or a second
driver commit, and both report success when the app catches a refused bypass.

C has three layers, each covering what the previous one cannot see:

| Layer                                | Stops                                                          | Request marked failed              |
| ------------------------------------ | -------------------------------------------------------------- | ---------------------------------- |
| Pinned pool                          | unscoped or late queries, transaction control, multi-statement | yes, for control statements        |
| `pg.Client` gate                     | any other client of the same `pg` copy                         | yes                                |
| Database privileges and commit guard | commits from drivers the process cannot see                    | no, only the caller sees the error |

## 3. Result matrix

| Scenario                            | A         | B         | C         |
| ----------------------------------- | --------- | --------- | --------- |
| nested-write                        | PASS      | PASS      | PASS      |
| lazy-promise                        | PASS      | PASS      | PASS      |
| interactive-transaction             | PASS      | PASS      | PASS      |
| interactive-rollback                | PASS      | PASS      | PASS      |
| batch                               | PASS      | PASS      | PASS      |
| batch-atomicity                     | PASS      | PASS      | PASS      |
| batch-of-one                        | PASS      | PASS      | PASS      |
| nested-transaction                  | PASS      | PASS      | PASS      |
| batch-inside-interactive            | PASS      | FAIL      | PASS      |
| isolation-level                     | PASS      | PASS      | PASS      |
| raw-queries                         | PASS      | PASS      | PASS      |
| raw-multi-statement                 | PERSISTED | PASS      | PASS      |
| raw-commit                          | PERSISTED | PASS      | PASS      |
| raw-disguised-commit                | PERSISTED | PASS      | PASS      |
| raw-commit-in-transaction           | PERSISTED | PASS      | PASS      |
| do-block-commit                     | PASS      | PASS      | PASS      |
| no-scope                            | PASS      | PASS      | PASS      |
| floating-write                      | PASS      | PASS      | PASS      |
| second-client-integrated            | PASS      | PASS      | PASS      |
| second-client-unmanaged             | PERSISTED | PERSISTED | PASS      |
| raw-pg-client                       | PERSISTED | PERSISTED | PASS      |
| swallowed-bypass                    | FAIL      | FAIL      | PASS      |
| invisible-driver                    | PERSISTED | PERSISTED | PASS      |
| invisible-truncate                  | PERSISTED | PERSISTED | PASS      |
| invisible-large-object              | PERSISTED | PERSISTED | PASS      |
| invisible-owner-truncate            | PERSISTED | PERSISTED | PERSISTED |
| escape-detector                     | n/a       | PASS      | n/a       |
| startup-owner                       | n/a       | n/a       | PASS      |
| startup-unguarded-table             | n/a       | n/a       | PASS      |
| startup-other-schema                | n/a       | n/a       | PASS      |
| handler-throws                      | PASS      | PASS      | PASS      |
| handler-deadline                    | PASS      | PASS      | PASS      |
| statement-hang                      | PASS      | PASS      | PASS      |
| client-disconnect                   | PASS      | PASS      | PASS      |
| prisma-timeout                      | FAIL      | PASS      | PASS      |
| caught-violation                    | FAIL      | PASS      | PASS      |
| connection-terminated               | PASS      | PASS      | PASS      |
| process-killed                      | PASS      | PASS      | PASS      |
| request-isolation                   | PASS      | PASS      | PASS      |
| concurrent-find-unique              | PASS      | FAIL      | PASS      |
| parallel-transactions               | FAIL      | PASS      | PASS      |
| global-client-in-callback           | PASS      | PASS      | PASS      |
| independent-transaction-in-callback | PASS      | FAIL      | FAIL      |
| same-key-contention                 | FAIL      | FAIL      | FAIL      |
| deferred-constraint                 | FAIL      | FAIL      | FAIL      |
| sequence-advance                    | RESIDUE   | RESIDUE   | RESIDUE   |
| setval                              | RESIDUE   | RESIDUE   | PASS      |
| advisory-lock                       | FAIL      | PASS      | PASS      |
| constraints-immediate               | PASS      | PASS      | FAIL      |

`escape-detector` runs once, in B, against the scope shared by B and C: it commits behind the
classifier's back and expects the close to report it.

## 4. Fidelity gaps of C

| Gap                                           | Effect on replay                                                          |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| Independent transaction inside a transaction  | fails after `maxWait`                                                     |
| Same unique key or row in concurrent requests | requests wait; a violation seen in production does not happen             |
| Deferred constraints and deferred triggers    | never checked, so a request that fails at `COMMIT` in production succeeds |
| `SET CONSTRAINTS ALL IMMEDIATE`               | the commit guard fires early and the write fails                          |
| Isolation level of app transactions           | dropped and counted; the request runs as `READ COMMITTED`                 |
| Parallel app transactions                     | run one after another                                                     |
| Standalone query during an app transaction    | by design it joins that transaction and is undone with it; not measured   |
| `tx.$transaction([])`                         | passes in C, fails in B, see below                                        |

With a plain client, `tx.$transaction([])` asks the pool for a second transaction, which would commit
on its own in production and times out in B. With C's query extension registered, no second
transaction was requested and the batch ran inside the outer one. The cause inside Prisma was not
established, so treat this behaviour as version dependent.

## 5. Limits of this evidence

- The "second driver" is simulated with a reference to `pg.Client.prototype.query` taken before the
  gate was installed. No second copy of `pg`, other driver or subprocess was installed.
- Not exercised: partitioned or foreign tables with the commit guard, serialization failures,
  deadlocks, `COPY`, cursors, Prisma `$on` events, NestJS, connection poolers such as PgBouncer.
- Approach A emits the `pg` 9 deprecation warning for concurrent `client.query()` calls on its
  interactive transaction.
- The `prisma` CLI 7.10.x is published without provenance, which the trust policy rejected during
  the spike, so it measured 7.9.1.
  [ADR-0014](../../docs/adr/0014-example-dependency-exceptions.md) later allowed 7.10.1 for the
  example service. A later run of the spike with Prisma 7.10.1
  gave the same matrix and limit probes on Node 24.19.0.
