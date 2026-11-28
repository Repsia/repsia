# ADR-0002: Project name and npm scope

- Status: accepted
- Date: 2026-11-28
- Phase: F0

## Context

Names appear in imports, binaries and environment variables, so they are expensive to change later.

## Decision

The project is **Repsia**: repository `github.com/Repsia/repsia`, binary `repsia`, packages
`@repsia/*`, environment variables `REPSIA_*`. All packages are private until a release phase.
Internal tooling lives in `tools/`, product packages in `packages/`.

## npm check on 2026-11-28

| Check                                     | Result                                                 |
| ----------------------------------------- | ------------------------------------------------------ |
| `npm view @repsia/spec`                   | `E404`: no such package                                |
| `npm view repsia`                         | `E404`: the unscoped name has no package               |
| Registry organisation lookup for `repsia` | `200` with no packages; an unknown scope answers `404` |

The scope is therefore not free: an npm account named `repsia` already exists. The project owner
confirmed that the account is theirs. Nothing was published.

## Consequences

- Before the first publish, verify the owner again with `npm org ls repsia`, enable two-factor
  authentication and publish only from CI with provenance (planned for F12).
- The unscoped name `repsia` is not reserved by publishing; revisit if squatting becomes a concern.

## Alternatives considered

- **Unscoped packages:** easy to squat and hard to recognise as one project.
- **Publishing placeholders now:** out of scope, and an empty release is a supply-chain liability.
