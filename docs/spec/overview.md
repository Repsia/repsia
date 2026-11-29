# Contract specification v0

`@repsia/spec` defines everything that crosses a package or process boundary. The JSON Schemas in
[`packages/spec/schemas/v0`](../../packages/spec/schemas/v0) are the source of truth; TypeScript
types and validators are generated from them, so an SDK in any language can conform.

Related: [canonical JSON and hashing](canonical-json.md), [versioning](versioning.md).

## Documents

| Contract (`validate` name) | Written by   | Read by              |
| -------------------------- | ------------ | -------------------- |
| `capture-record`           | SDK, capture | Pool, runner, diff   |
| `ingest-batch`             | SDK          | Pool                 |
| `ingest-result`            | Pool         | SDK                  |
| `snapshot-request`         | Window       | Pool                 |
| `snapshot-manifest`        | Pool         | Window, SDK          |
| `replay-result`            | SDK, replay  | Runner, diff         |
| `coverage-map`             | Window       | Selection            |
| `selection-result`         | Selection    | Window, runner       |
| `normalization-config`     | User         | Diff                 |
| `scrub-rules`              | User         | SDK                  |
| `project-config`           | User         | Window, runner, SDK  |
| `report`                   | Report       | CLI, MCP, people, CI |
| `pool-health`              | Pool         | Clients              |
| `pool-error`               | Pool         | Clients              |

Every object is closed: an unknown property is an error. The documents that are stored or exchanged
between phases also carry `specVersion` and may carry `extensions`, a map reserved for additions
that consumers must be free to ignore. The pool envelopes (`ingest-batch`, `ingest-result`,
`snapshot-request`, `pool-error`) carry neither. `report.intent` is reserved for intent
verification and must be empty in v0.

## Using the package

```ts
import { validate } from "@repsia/spec";

const result = validate("capture-record", input);
if (result.valid) {
  result.document.shadowId;
}
```

Errors hold an instance path, a keyword and a message. They never hold the rejected value, but a
path can contain a property name taken from captured data, so do not log paths from captures.

## Rules the schemas enforce

- No `authorization`, `cookie`, `set-cookie` or `proxy-authorization` header in any casing, in any
  header map. Header names are lower case.
- Outbound URLs are absolute `http` or `https` URLs without user information.
- `scrub` metadata is mandatory on every capture record.
- `shadowId`, `snapshotId` and `runId` are 16 to 64 characters of `a-z`, `0-9` and `-`, so they are
  safe as file names on any file system.
- File references (`coverage.reference`, coverage paths, resolver modules) are relative and cannot
  contain `..`.
- A project configuration needs at least one exact replay database host, port and database.
- A report holds paths, counts and example ids, never captured values. Unrecorded calls include
  their URL, which can contain scrubbed values.

## Limits

| Limit                        | Value              | Enforced by                  |
| ---------------------------- | ------------------ | ---------------------------- |
| Body `byteLength`            | 1 048 576          | Schema                       |
| Text body characters         | 1 048 576          | Schema                       |
| Base64 body characters       | 1 398 104          | Schema                       |
| JSON nesting                 | 32 containers      | Schema                       |
| String inside a JSON value   | 262 144 characters | Schema                       |
| Array inside a JSON value    | 10 000 items       | Schema                       |
| Object inside a JSON value   | 1 000 properties   | Schema                       |
| Headers per map, values each | 200, 100           | Schema                       |
| Outbound calls, events       | 200, 200           | Schema                       |
| Entities                     | 500                | Schema                       |
| Records per batch, snapshot  | 100, 10 000        | Schema                       |
| Canonical record bytes       | 8 388 608          | Producer and pool (`limits`) |
| Decompressed request bytes   | 33 554 432         | Pool (`limits`)              |

Entity data starts one level down, because the data object is itself a container.

## Rules a schema cannot express

Producers must hold them and consumers must check the ones they depend on.

- `byteLength` equals the number of bytes of the body, before base64 encoding. For a JSON body it
  is the length of its canonical form.
- The real size of a record stays within `limits.recordBytes`.
- `sequence` is unique within a record and within each list of a replay result, in start order.
- Shadow ids are unique within a batch, a manifest, a selection and a coverage map.
- A line range has `start` not greater than `end`.
- Credentials in other places (custom headers, query parameters, bodies, extensions) are the job of
  the scrub rules.
- Captured values are untrusted input, including keys.

## Replay file protocol

The runner prepares a snapshot directory, starts one build of the service per side and sends each
recorded inbound request with the header `x-shadow-id`. The SDK writes one result per request.

```text
$REPSIA_SNAPSHOT_DIR/
  manifest.json                 snapshot-manifest
  records/<shadowId>.json       capture-record, canonical JSON
$REPSIA_RESULTS_DIR/
  base/<shadowId>.json          replay-result
  baseNoise/<shadowId>.json     replay-result
  head/<shadowId>.json          replay-result
```

- The SDK writes `<shadowId>.json.tmp` and renames it, so a reader never sees a partial result.
- The runner treats a missing or invalid result as unreliable, never as unchanged.
- `coverage.reference` is relative to `REPSIA_RESULTS_DIR`.
- The SDK validates each record and compares its hash with the manifest before using it.
- A `x-shadow-id` header has no effect unless the SDK is in replay mode and its guards pass.

## Environment variables

All of them are exported as `environmentVariables`.

| Variable               | Mode            | Meaning                                                            |
| ---------------------- | --------------- | ------------------------------------------------------------------ |
| `REPSIA_MODE`          | All             | `off` (default), `capture` or `replay`                             |
| `REPSIA_SERVICE`       | All             | Service name                                                       |
| `REPSIA_CODE_VERSION`  | All             | Git commit of the running build                                    |
| `REPSIA_CONFIG_PATH`   | All             | Path of `repsia.config.json`                                       |
| `REPSIA_SAMPLE_RATE`   | Capture         | Fraction of requests to capture, from 0 to 1                       |
| `REPSIA_PSEUDONYM_KEY` | Capture         | Secret key for the `pseudonymize` scrub action                     |
| `REPSIA_POOL_URL`      | Capture, window | Base URL of the pool                                               |
| `REPSIA_INGEST_TOKEN`  | Capture         | Token with the `ingest` scope                                      |
| `REPSIA_READ_TOKEN`    | Window          | Token with the `read` scope, never given to a service under replay |
| `REPSIA_SIDE`          | Replay          | `base`, `baseNoise` or `head`                                      |
| `REPSIA_SNAPSHOT_DIR`  | Replay          | Directory the SDK reads                                            |
| `REPSIA_RESULTS_DIR`   | Replay          | Directory the SDK writes                                           |

## Exit codes

| Code | Constant                    | Report verdict     |
| ---- | --------------------------- | ------------------ |
| 0    | `noUnexpectedChange`        | `pass`             |
| 1    | `changesDetected`           | `changes-detected` |
| 2    | `inconclusive`              | `inconclusive`     |
| 3    | `usageOrConfigurationError` | `error`            |

Code 3 also covers a run that failed and produced an `error` report.

## Configuration and outcome resolvers

`repsia.config.json` is a `project-config` document. Commands are argument vectors, run without a
shell. Each entry of `outcomeResolvers` names a module and an export that implements
`OutcomeResolver` for one method and route template. See
[ADR-0008](../adr/0008-outcome-resolver-model.md).

## Pool API

[`pool.v0.yaml`](../../packages/spec/openapi/pool.v0.yaml) describes batch ingest, health, snapshot
creation, manifest read and download. `ingest` and `read` tokens are separate bearer schemes.

## Conformance

`@repsia/spec/testing` exports the synthetic fixtures, canonical JSON and match key vectors, and
`findConformanceFailures`, which runs any validator against every fixture. Implementations in other
languages can read the same files from the package's `fixtures` directory. Error paths and keywords
follow Ajv; a validator that reports them differently should assert acceptance and rejection only.

## Changing the contract

1. Change the schema, then add a valid and an invalid fixture.
2. Run `pnpm --filter @repsia/spec generate` and commit the result.
3. Run `pnpm --filter @repsia/spec test` and `pnpm --filter @repsia/spec lint:openapi`.
4. Apply the [versioning rules](versioning.md) and update this document.
