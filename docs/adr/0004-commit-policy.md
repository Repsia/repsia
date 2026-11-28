# ADR-0004: Commit policy and merging

- Status: accepted
- Date: 2026-11-28
- Phase: F0

## Context

Contributions need a lightweight provenance statement and a history that tools can read.

## Decision

- Conventional Commits, checked by commitlint on every pull request.
- Developer Certificate of Origin sign-off on every non-merge commit, matching the author email,
  checked by `tools/repo-checks` using only Node built-ins.
- Rebase merge only, so the commits that were checked are the commits that land.

## Consequences

- Squash merging is disabled; contributors tidy their own history.
- Bots must sign off too; Renovate is configured to do so.
- A pull request can edit the checker that judges it. Code ownership on every path and review before
  merging are the control.
- Sign-offs publish the author email. Contributors may use their GitHub no-reply address.

## Alternatives considered

- **A DCO app:** one more third party with access to the repository, and not testable locally.
- **A contributor licence agreement:** more friction than an Apache-2.0 project of this size needs.
