# Architecture overview

> **Status.** Phase F0 delivered the repository foundations, phase F1 the
> [contract specification](../spec/overview.md) and phase F2 the example applications. Flows and
> runtime packages described here are still the planned design. The spikes may change it, and each
> change updates this document.

## What Repsia does

A Node SDK samples production traffic (inbound request, outbound HTTP calls and their responses, the
HTTP response and the persisted entities), scrubs it inside the process and exports it to a pool. In
CI or on a developer machine, a **window** freezes a snapshot of the pool, boots the `base` and
`head` builds of the service in git worktrees and replays the same requests against both with no real
side effects. A **3-way diff** (production recording, `base`, `head`) over the persisted entities
produces a verdict, delivered through a CLI and an MCP server.

Unlike tools that simulate the database during replay, Repsia reads from a real database, rolls every
write back and compares `base` against `head`.

## Components

| Component         | Location                 | Responsibility                                                                         | Does not                          | Phase    |
| ----------------- | ------------------------ | -------------------------------------------------------------------------------------- | --------------------------------- | -------- |
| spec              | `packages/spec`          | JSON Schemas, pool OpenAPI, cross-package interfaces, fixtures, conformance kit        | Contain logic                     | F1       |
| sdk-node, capture | `packages/sdk-node`      | Tap, scrub, export a sample of traffic                                                 | Alter or delay a response         | F3       |
| sdk-node, replay  | `packages/sdk-node`      | Startup guards, per-request rollback, HTTP from the recording, event capture, coverage | Talk to the pool                  | F6, F9   |
| pool              | `packages/pool`          | Authenticated ingest, storage adapters, TTL, immutable snapshots, client               | Run user code                     | F4       |
| diff              | `packages/diff`          | Canonical JSON, normalization, 3-way diff, aggregation; a pure library                 | Perform I/O                       | F5       |
| runner            | `packages/runner`        | Worktrees, build and boot `base` and `head`, dispatch requests, collect results        | Compare                           | F7       |
| report            | `packages/report`        | Validated JSON report and Markdown summary                                             | Decide what to run                | F8       |
| selection         | `packages/selection`     | Cross the git diff with V8 coverage, control sample, gaps                              | Run services (it uses the runner) | F9       |
| window            | `packages/window`        | Orchestrate open, run, status, diffs, explain, gaps; run history                       | Present output                    | F10      |
| cli               | `packages/cli`           | The `repsia` binary, a thin layer over `window`                                        | Hold business logic               | F10      |
| mcp               | `packages/mcp`           | stdio MCP server, a thin layer over `window`                                           | Hold business logic               | F11      |
| quote-service     | `examples/quote-service` | Example application, demo and end-to-end fixture                                       | Ship to users                     | F2       |
| provider-mock     | `examples/provider-mock` | Deterministic fake HTTP provider                                                       | Contact real services             | F2       |
| spikes            | `spikes/`                | Disposable experiments                                                                 | Enter the build                   | S1 to S5 |

What exists today: `packages/spec`, `tools/repo-checks` (comment, sign-off and secret file checks),
`examples/quote-service`, `examples/provider-mock` and `spikes/prisma-rollback`.

## Dependencies between packages

`spec` depends on nothing internal, and every other package depends on it for anything that crosses a
boundary. `window` composes `pool` (client only), `selection`, `runner`, `diff` and `report`. `cli`
and `mcp` depend only on `window` and `spec`. Packages never import each other's internals.

## Data flow

```mermaid
flowchart LR
  subgraph TB1["TB1 · Production process (raw data)"]
    APP[User service] --> TAP[Tap and outcome resolver] --> SCRUB[Scrubber] --> EXP[Bounded async exporter]
  end
  subgraph TB2["TB2 · Pool (scrubbed data)"]
    ING[Ingest API] --> META[(Metadata)]
    ING --> BLOB[(Payloads)]
    META --> SNAP[Immutable snapshots]
    BLOB --> SNAP
  end
  subgraph TB3["TB3 · Window sandbox (local or CI)"]
    WIN[Window] --> SEL[Selection] --> RUN[Runner]
    RUN --> BASE[base in replay]
    RUN --> HEAD[head in replay]
    BASE -->|transaction and rollback| DB[(Replay database)]
    HEAD -->|transaction and rollback| DB
    BASE --> DIFF[3-way diff]
    HEAD --> DIFF
    DIFF --> REP[Report]
  end
  subgraph TB4["TB4 · Agent or developer"]
    CLI[CLI]
    MCP[MCP server]
  end
  EXP -->|HTTPS with ingest token| ING
  SNAP -->|HTTPS with read token| WIN
  REP --> CLI
  REP --> MCP
```

### Capture

1. The tap copies a sampled request, its outbound calls and the response.
2. After the response is sent, the user's outcome resolver reads the persisted entities.
3. The scrubber applies declarative rules before anything leaves the process.
4. A bounded queue exports compressed batches to the pool.

Every failure on this path is swallowed and counted: capture fails open.

### Replay

1. Opening a window freezes a manifest of record ids and content hashes, downloaded into a verified
   local cache.
2. Selection chooses the requests that execute changed lines, plus a control sample.
3. The runner boots `base`, optionally a second `base` run to detect noise, and `head`.
4. Each request carries an `x-shadow-id` header. The SDK starts only if its guards pass, runs database
   work in a transaction that is rolled back, answers outbound HTTP from the recording, captures
   events instead of publishing them and denies other egress.
5. The SDK writes one result per request; the diff compares and the report summarises.

### Replay file protocol

The SDK reads recordings from `REPSIA_SNAPSHOT_DIR` and writes results under `REPSIA_RESULTS_DIR`.
There are no control ports, which keeps replay easy to debug and to implement in other languages.
The [specification](../spec/overview.md#replay-file-protocol) defines the layout and the variables.

### Exit codes

| Code | Meaning                      |
| ---- | ---------------------------- |
| 0    | No unexpected change         |
| 1    | Changes detected             |
| 2    | Inconclusive run             |
| 3    | Usage or configuration error |

## Trust boundaries

| Boundary               | Holds                        | Main guarantees                                                                                              |
| ---------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| TB1 Production process | The only raw data            | SDK fails open, never alters or delays responses, scrubs before export                                       |
| TB2 Pool               | Scrubbed data only           | Token authentication, TLS, encryption at rest, TTL, payload-free access logs, a tripwire for unscrubbed data |
| TB3 Window             | Scrubbed data, user code     | Explicit replay flag, database host allowlist, deny-by-default egress, fail-closed startup check             |
| TB4 Agent or developer | Reports with captured values | Captured values are escaped, labelled and treated as untrusted input for an LLM                              |

Threats and mitigations are in the [threat model](../threat-model.md).

## Design decisions

Recorded: the contract's source of truth ([ADR-0006](../adr/0006-contract-schema-language.md)),
the replay file protocol ([ADR-0007](../adr/0007-replay-file-protocol.md)), outcome resolvers
([ADR-0008](../adr/0008-outcome-resolver-model.md)), canonical JSON and matching
([ADR-0009](../adr/0009-canonical-json-and-match-key.md)) and the contract's bounds
([ADR-0010](../adr/0010-bounded-and-closed-contract.md)).

To record in their phase:

- Noise is detected by running `base` twice, with declarative rules for the rest (S5, F5).
- The sequence of outbound calls is compared, besides responses, entities and events (F5).
- Coverage is collected in the window, never in production (S3, F9).

## Open questions

Outbound interception (S2), coverage attribution (S3), production overhead (S4) and noise (S5) are
unproven. Spike S1 answered per-request rollback with limits, recorded in
[ADR-0015](../adr/0015-per-request-rollback.md). See [assumptions](../plan/assumptions.md).
