# Threat model

STRIDE analysis per trust boundary. Scope and boundaries are described in the
[architecture overview](architecture/overview.md). Last reviewed in phase F1, on 2026-11-28.

**How to read it.** _Owner_ is the phase that must deliver and test the mitigation. _Status_ is
`planned` until a test or a configuration in this repository proves it, then `in place`. A phase that
touches a boundary updates its rows.

## Assets

1. Raw production requests, responses and entities (TB1 only).
2. Scrubbed captures and snapshots (TB2, TB3, TB4). Scrubbing can miss data, so they stay sensitive.
3. Pool tokens, encryption keys and replay database credentials.
4. The integrity of the verdict, which people and agents use to merge code.
5. The integrity of the published packages, which run inside production processes.

## Attackers

An external client of the instrumented service; someone with network access to the pool; the author of
a pull request whose code runs in a window; a malicious or compromised dependency or action; a
holder of a leaked token; and content in captured data that tries to instruct an LLM.

## Assumptions

The production host, the pool operator's infrastructure and the CI provider are not already
compromised. Repsia does not protect a service from its own legitimate operators.

## TB1: Production process

The only place raw data exists. The SDK must fail open and never alter or delay responses.

| ID    | STRIDE                 | Threat                                                                                                | Mitigation                                                                                                                                                                                                                                 | Owner   | Status  |
| ----- | ---------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ------- |
| TB1-1 | Spoofing               | A forged `x-shadow-id` or a stray `REPSIA_*` variable makes production traffic enter replay behaviour | Replay needs an explicit flag and passing guards, refuses to start in a production environment, and capture ignores client-supplied replay headers                                                                                         | F6      | planned |
| TB1-2 | Tampering              | The tap mutates request bodies, streams, headers or entities that the service then uses               | The tap copies and never mutates; outcome resolvers run after the response is sent; transparency tests compare behaviour with and without the SDK                                                                                          | F3      | planned |
| TB1-3 | Repudiation            | Nobody can tell which scrub rules were applied to an exported record                                  | Every record carries the ruleset version and per-rule counts; the contract makes them mandatory (schema and fixtures in `packages/spec`). F3 must fill them truthfully                                                                     | F1, F3  | planned |
| TB1-4 | Information disclosure | Credentials or personal data leave the process, or appear in SDK logs and errors                      | Scrub before enqueueing, drop credential headers (the contract also rejects them and URL user information, tested in F1), deny by default for unlisted fields where configured, never log payloads, test against a synthetic secret corpus | F3      | planned |
| TB1-5 | Denial of service      | Large bodies, a slow pool or a failing scrubber add latency, exhaust memory or crash the host         | Sampling, size and depth limits, a bounded queue that drops, timeouts, all errors caught, an overhead budget measured by a spike                                                                                                           | S4, F3  | planned |
| TB1-6 | Elevation of privilege | The SDK or one of its dependencies gains code execution inside the production service                 | Minimal runtime dependencies, no remote configuration or dynamic code, releases published from CI with provenance                                                                                                                          | F3, F12 | planned |

## TB2: Pool

Scrubbed data only: token authentication, TLS, encryption at rest, TTL and access logs without payloads.

| ID    | STRIDE                 | Threat                                                                                     | Mitigation                                                                                                                                        | Owner   | Status  |
| ----- | ---------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------- |
| TB2-1 | Spoofing               | A stolen or guessed token submits or reads captures                                        | High-entropy tokens stored hashed, separate `ingest` and `read` schemes per route in the pool API (F1, tested), rotation and revocation, TLS only | F1, F4  | planned |
| TB2-2 | Tampering              | Captures or snapshots are altered, steering the verdict                                    | Immutable snapshots with content hashes verified by the client; ingest cannot overwrite a record                                                  | F4, F10 | planned |
| TB2-3 | Repudiation            | Nobody can tell who uploaded, read or deleted data                                         | Append-only access log with token id, operation and record ids, never payloads                                                                    | F4      | planned |
| TB2-4 | Information disclosure | Storage, backups, logs or error responses expose captures                                  | Encryption at rest, TTL with verified deletion, payload-free logs, a tripwire that rejects records that still hold secrets                        | F4      | planned |
| TB2-5 | Denial of service      | Oversized or high-volume ingest exhausts storage or compute, including decompression bombs | Size, length and depth limits in the schemas (F1, tested), record and batch byte limits, bounded decompression, per-token rate limits and quotas  | F4      | planned |
| TB2-6 | Elevation of privilege | An ingest token reads data, or crafted identifiers reach other files or queries            | Scope checks on every route, server-generated storage keys, parameterised queries, path traversal tests                                           | F4      | planned |

## TB3: Window sandbox

Replay in local or CI runs: explicit flag, database host allowlist, deny-by-default egress and a fail-closed startup check. The code under test is not trusted.

| ID    | STRIDE                 | Threat                                                                                                            | Mitigation                                                                                                                                                                                                                                                                | Owner      | Status  |
| ----- | ---------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------- |
| TB3-1 | Spoofing               | A replay database or provider host resolves to a real production system                                           | Database host allowlist checked at startup against the actual connection, documented least-privilege credentials, outbound calls answered only from the recording                                                                                                         | F6         | planned |
| TB3-2 | Tampering              | Writes persist through autocommit, a second connection, a nested transaction, a trigger, a sequence or a `dblink` | Every access pinned to a rolled-back transaction, bypass attempts fail the request, a database commit guard refuses other writers, no owner credential in the service, a disposable database for what rollback cannot undo ([ADR-0015](adr/0015-per-request-rollback.md)) | S1, F6     | planned |
| TB3-3 | Repudiation            | A run cannot show which snapshot, commits and configuration produced its verdict                                  | Run history records snapshot id and hashes, commits, configuration hash and counts of blocked calls                                                                                                                                                                       | F10        | planned |
| TB3-4 | Information disclosure | The code under test sends captured data or CI secrets to the network                                              | Deny-by-default egress covering sockets, subprocesses documented as a limit, a scrubbed child environment, results kept in a restricted directory and deleted by retention                                                                                                | S2, F6, F7 | planned |
| TB3-5 | Denial of service      | A service hangs, loops or fills the disk and blocks the run or the database                                       | Timeouts for boot, request and transaction, bounded output, process-tree cleanup, an inconclusive verdict instead of a pass                                                                                                                                               | F7, F10    | planned |
| TB3-6 | Elevation of privilege | Pull request code run by the window takes over the CI runner or developer machine                                 | Run only in unprivileged jobs without secrets for untrusted forks, never on `pull_request_target`, document that replay isolation is not a sandbox against hostile code                                                                                                   | F7, F12    | planned |

## TB4: Agent or developer

CLI and MCP output. Captured values are untrusted input for an LLM.

| ID    | STRIDE                 | Threat                                                                                                    | Mitigation                                                                                                                                | Owner    | Status  |
| ----- | ---------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------- |
| TB4-1 | Spoofing               | Captured text imitates tool output or a system instruction so an agent trusts it as Repsia's voice        | Structured output that separates data from messages, captured values escaped and labelled untrusted                                       | F8, F11  | planned |
| TB4-2 | Tampering              | Injected content changes the verdict shown, for example through Markdown or terminal escape sequences     | Verdict computed only from structured data, rendering escapes Markdown and control characters                                             | F8, F10  | planned |
| TB4-3 | Repudiation            | An agent acts on a result and nobody can reconstruct what it was shown                                    | Reports are stored with run ids and every response references one                                                                         | F10, F11 | planned |
| TB4-4 | Information disclosure | Residual personal data enters a model context, a CI log or a pull request comment                         | A paths-only mode without values, bounded examples, values off by default in shared output                                                | F8, F11  | planned |
| TB4-5 | Denial of service      | Huge diffs exhaust an agent's context or a terminal                                                       | Pagination, truncation and aggregation with explicit limits                                                                               | F8, F11  | planned |
| TB4-6 | Elevation of privilege | Injected instructions make the agent run commands, read files or reach other tools through the MCP server | A narrow tool set that accepts no commands or arbitrary paths, validated arguments, documentation that agents must not obey captured text | F11      | planned |

## Repository and supply chain

| ID   | STRIDE                 | Threat                                                      | Mitigation                                                                                                                        | Owner | Status   |
| ---- | ---------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----- | -------- |
| SC-1 | Spoofing               | Someone publishes packages that pose as Repsia              | Own the npm scope, two-factor authentication, publish from CI with provenance                                                     | F12   | planned  |
| SC-2 | Tampering              | A moved tag or a new malicious release changes what CI runs | Actions pinned by SHA, images by digest, committed lockfile, release age delay                                                    | F0    | in place |
| SC-3 | Tampering              | Unreviewed changes reach `main`                             | Branch ruleset described in `CONTRIBUTING.md`, applied by a maintainer                                                            | F0    | planned  |
| SC-4 | Repudiation            | The origin of a contribution is unclear                     | Developer Certificate of Origin check                                                                                             | F0    | in place |
| SC-5 | Information disclosure | A secret or key file is committed                           | `.gitignore`, gitleaks and a history-wide file name check on every pull request and push; push protection enabled by a maintainer | F0    | in place |
| SC-6 | Denial of service      | Runaway or repeated workflow runs                           | Job timeouts and concurrency groups                                                                                               | F0    | in place |
| SC-7 | Elevation of privilege | A pull request obtains write permissions or secrets         | No `pull_request_target`, `permissions: {}` by default, no persisted credentials, no repository secrets                           | F0    | in place |

## Known limits

- A pull request can edit the workflows, checkers and scanner configuration that evaluate it. Review
  by a code owner is the control, and it is weak while there is a single maintainer.
- Pattern-based scrubbing cannot prove the absence of personal data.
- Transaction rollback does not undo sequences, external effects of database functions or anything
  sent outside the database.
