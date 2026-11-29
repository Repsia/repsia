# ADR-0014: Dependency exceptions for the example stack

- Status: accepted
- Date: 2026-11-28
- Phase: F2

## Context

Installing the example's dependencies under the policy of ADR-0005 fails or raises advisories. This
record extends that policy; it does not replace it.

## Decision

- `trustPolicyExclude` gains `prisma@7.10.1`. It was published by the account `prismabot`, without the
  provenance that 7.9.1 and earlier 7.x releases carry. Before excluding it we checked that this account
  is the package's only maintainer, that `@prisma/client`, `@prisma/engines` and `@prisma/adapter-pg`
  7.10.1 do carry provenance, and that the repository they name, `prisma/orm`, is the renamed
  `prisma/prisma`. This does not prove how the excluded tarball was built.
- Two overrides remove advisories: `effect` under `@prisma/config@7.10.1` becomes 3.22.5, and `glob`
  under `archiver-utils@5.0.2` becomes 14.0.6.
- Install scripts run only for `prisma` and `@prisma/engines`. `cpu-features`, `protobufjs` and `ssh2`,
  which arrive with Testcontainers, are refused.
- Installing the whole workspace needs Node 22.22 or newer, which Testcontainers requires.
  `engineStrict` stays on. The `engines` of published packages is a separate promise and does not
  change.

## Consequences

- Remove each exception when an upgrade makes it unnecessary. The override and exclusion selectors name
  exact versions, so an upgrade does not inherit them silently.
- The overrides run versions that their parents did not declare; generation, migration and integration
  tests exercise them.

## Alternatives considered

- **Prisma 7.9.1:** keeps provenance but depends on versions with high severity advisories.
- **Testcontainers 12.0:** declares no Node range but depends on the same releases of `undici`.
- **Turning off the trust policy or `strictDepBuilds`:** removes protection for every dependency.
