# ADR-0005: CI and supply-chain security baseline

- Status: accepted
- Date: 2026-11-28
- Phase: F0

## Context

A tool that handles production data is an attractive supply-chain target from its first commit.

## Decision

- Actions are pinned by commit SHA and container images by digest. Renovate proposes updates after a
  three day delay.
- Workflows declare `permissions: {}` and each job requests what it needs. Checkouts do not persist
  credentials. `pull_request_target` is not used. Event data reaches shell steps only through
  environment variables.
- CodeQL analyses TypeScript and the workflows; dependency review fails on moderate or worse.
- Gitleaks runs from its official image, with no network, over the full history. Its configuration
  extends the default rules and rejects environment and key files. The published gitleaks action
  requires a paid licence for organisations.
- Gitleaks never reads binary files, so `pnpm check:secret-files` separately rejects environment and
  key file names anywhere in the history of the checked commit.
- pnpm refuses unreviewed install scripts, exotic transitive sources, versions younger than three
  days and trust downgrades. `undici-types@6.21.0`, a type-only dependency of `@types/node` 22, is
  the single exception to the downgrade rule: it was published by the same maintainer from the same
  repository as the preceding release.

## Consequences

- Urgent upgrades need an explicit exclusion that a reviewer can see.
- A pull request can change the workflows and scanner configuration that evaluate it; review by a
  code owner is the control, together with the repository settings listed in `CONTRIBUTING.md`.

## Alternatives considered

- **Tag references:** mutable, so a compromised tag would run with our permissions.
- **Dependabot:** does not cover the container image reference and offers less control over grouping
  and release age.
