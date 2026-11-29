# ADR-0007: Replay through files

- Status: accepted
- Date: 2026-11-28
- Phase: F1

## Context

During replay the runner must hand recordings to a service under test and collect what it did. The
service is untrusted pull request code, possibly written in another language later.

## Decision

The SDK reads a snapshot directory and writes one result file per request and side, as laid out in
the [specification](../spec/overview.md#replay-file-protocol). The only in-band signal is the
`x-shadow-id` header. Results are written to a temporary file and renamed. Identifiers are
restricted so that they are safe file names. Names, variables and exit codes are exported constants.

## Consequences

- No ports, no handshake, and a run can be inspected and repeated from disk.
- Captured data rests on disk, so F7 and F10 must restrict permissions and delete it by retention.
- A result is only visible once the request ends; a hung request is detected by timeout.
- The service under test can write anything into the results directory, so the runner validates
  every file and does not follow references outside it.

## Alternatives considered

- **A control API in the runner:** needs a port, authentication and egress exceptions in a sandbox
  that denies the network.
- **Standard output:** mixes with application logs, which would then carry payloads.
- **One file per side:** concurrent writers, and one crash loses every result.
