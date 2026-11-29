# Assumptions

Each assumption names the phase that confirms or replaces it. Last updated on 2026-11-28.

| ID  | Assumption                                                                                                         | Basis                                                                                          | Revisit in  |
| --- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ----------- |
| A1  | The project is named Repsia and owns the `@repsia` npm scope                                                       | Confirmed by the owner, ADR-0002                                                               | F12         |
| A2  | Repsia is an independent, public project with only synthetic example data                                          | Confirmed by the owner                                                                         | Every phase |
| A3  | Development uses Node 26; the SDK must run on Node 22.18, 24 and 26                                                | Default, ADR-0001                                                                              | F3, F6      |
| A4  | The first supported stack is NestJS with Prisma 7 on PostgreSQL through `@prisma/adapter-pg`                       | Default                                                                                        | F2, S1      |
| A5  | Every database access of a replayed request can be forced into a transaction that rolls back                       | Partly confirmed by S1, ADR-0015: needs a guarded, disposable database and no owner credential | F6, F7      |
| A6  | Outbound HTTP through `fetch`, undici and `http` can be intercepted, attributed to a request and denied by default | Unproven                                                                                       | S2          |
| A7  | Executed TypeScript lines can be attributed to each request with V8 coverage                                       | Unproven                                                                                       | S3          |
| A8  | The capture overhead can be kept within a budget that production owners accept                                     | Unproven                                                                                       | S4          |
| A9  | Non-determinism between two identical runs can be filtered well enough to give a useful verdict                    | Unproven                                                                                       | S5          |
| A10 | Users can provide a replay database whose drift from production leaves most requests comparable                    | Unproven                                                                                       | F10         |
| A11 | The v0 is validated against `examples/quote-service` before any real service                                       | Default                                                                                        | F12         |
| A12 | Events are captured at an explicit SDK seam; real queues are outside the v0                                        | Default, contract `EventSink`                                                                  | F6          |
| A13 | The user declares which entities to compare through an outcome resolver per route                                  | Decided, ADR-0008                                                                              | F3, F6      |
| A14 | A single maintainer reviews and merges; stricter review rules start with a second one                              | Current fact                                                                                   | F12         |

## Phase map

F0 foundations, F1 contract, F2 example service, S1 to S5 spikes, F3 SDK capture, F4 pool, F5 diff,
F6 SDK replay, F7 runner, F8 report, F9 selection, F10 window and CLI, F11 MCP, F12 hardening.
