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
- A report has no field for captured values. Field paths can contain captured keys, and routes and
  URLs of unrecorded calls can contain scrubbed values and control characters, so renderers escape
  them. `truncated` says that a list hit its limit.
- A `pass` report lists no changes, and an `error` report states an `error`.
- A request path starts with exactly one `/`. A runner appends it to the service origin as text and
  never resolves it as a URL reference.

## Field paths

A `path` is a [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) in which a segment `*` matches
any one member or item. A path covers the whole subtree under it, and `""` is the root. The root
depends on the target:

| Target                                               | Root                                 |
| ---------------------------------------------------- | ------------------------------------ |
| `response.status`, `inbound.path`, `outbound.url`    | The value itself: only `""` applies  |
| `response.headers`, any `*.headers`, `inbound.query` | The map: `/content-type`             |
| `response.body`, any `*.body`                        | The JSON body value                  |
| `entities`, `result.outcome.entities`                | One entity: `/data/annualPremium`    |
| `events`                                             | One event: `/payload/quoteId`        |
| `events.payload`                                     | The payload of one event: `/quoteId` |
| `outbound`                                           | One call: `/request/body/value`      |

`entityType` narrows a rule or a report change to entities of one type, `eventName` to events of one
name. A body path applies to `json` bodies only.

## Scrub rule semantics

- Every rule that matches a value applies, and the most protective action wins, in this order:
  `remove`, `redact`, `pseudonymize`, `keep`. Order in the file does not matter.
- `defaultAction` decides what happens to values no rule matches, in query parameters, headers,
  bodies, event payloads and entity data. With `remove`, only values covered by a rule survive. It
  never removes the method, the path, the URL or the status.
- A rule cannot keep a credential header.
- A body that a rule targets but that cannot be inspected (`text` or `base64` under a path rule) is
  removed with its record rather than exported unscrubbed.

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
- A producer that cannot represent a body completely and faithfully drops the whole record. It
  never omits, truncates or downgrades a body, because an absent body means an empty one.
- A `json` body is used only when parsing and canonicalising it loses nothing: unique member names,
  no lone surrogates, numbers a double holds exactly and bounds respected. The same holds for event
  payloads and entity data. Replay answers with the canonical form, not the original bytes.
- A request with an outbound call that got no response (timeout, reset) is dropped in v0.
- A URL that exceeds its limit after normalisation cannot be recorded or matched.
- Shadow ids are unique within a batch, a manifest, a selection and a coverage map.
- A line range has `start` not greater than `end`.
- Credentials in other places (custom headers, query parameters, bodies, extensions) are the job of
  the scrub rules.
- Captured values are untrusted input, including keys: a map can hold `__proto__`.

## Patterns

Patterns have ECMA-262 semantics with the `u` flag. In particular `$` matches only at the very end;
validators in other languages must not accept a trailing newline. Calendar validity of timestamps is
not checked.

## Request and call representation

- `inbound.path` is the path as received, still percent-encoded, without the query.
- `inbound.query` holds names and values decoded as `URLSearchParams` does. The order of values of
  one name is kept; the order between names is not.
- In a replay result, `outbound` holds the calls answered from the recording and
  `unrecordedOutbound` the calls with no match. No call is in both. They share one `sequence`
  numbering in start order.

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

Code 3 also covers a run that failed and produced an `error` report. A failure before the run can
be identified, such as an unreadable configuration or an unknown git reference, exits 3 without a
report.

## Configuration and outcome resolvers

`repsia.config.json` is a `project-config` document. Commands are argument vectors, run without a
shell. Each entry of `outcomeResolvers` names a module and an export that implements
`OutcomeResolver` for one method and route template. See
[ADR-0008](../adr/0008-outcome-resolver-model.md).

## Pool API

[`pool.v0.yaml`](../../packages/spec/openapi/pool.v0.yaml) describes batch ingest, health, snapshot
creation, manifest read and download. `ingest` and `read` tokens are separate bearer schemes. The
pool expires records by the time it received them, never by the client's `capturedAt`.

## Conformance

`@repsia/spec/testing` exports the synthetic fixtures, canonical JSON and match key vectors, and
`findConformanceFailures`, which runs any validator against every fixture. Implementations in other
languages can read the same files from the package's `fixtures` directory. Error paths and keywords
follow Ajv; a validator that returns no `errors` is checked for acceptance and rejection only.

## Changing the contract

1. Change the schema, then add a valid and an invalid fixture.
2. Run `pnpm --filter @repsia/spec generate` and commit the result.
3. Run `pnpm --filter @repsia/spec test` and `pnpm --filter @repsia/spec lint:openapi`.
4. Apply the [versioning rules](versioning.md) and update this document.
