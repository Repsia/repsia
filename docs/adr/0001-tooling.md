# ADR-0001: Repository tooling

- Status: accepted
- Date: 2026-11-28
- Phase: F0

## Context

Every later phase needs one pipeline that is strict, reproducible and light on dependencies. The SDK
runs inside other people's services, so it must work on older Node releases than we develop on.

## Decision

- pnpm 12 workspaces, with the exact version in `packageManager` and a committed lockfile.
- Node 26 for development; `engines` requires 22.18 or newer, the first Node 22 line that runs
  TypeScript without flags. CI runs 22, 24 and 26. `@types/node` stays on 22 so that code cannot use
  APIs missing on the oldest supported release.
- TypeScript 6.0, strict, with project references: each package has a solution `tsconfig.json`, a
  build project for `src` and a test project for `test`.
- ESLint with the `@eslint/js` recommended rules and typescript-eslint `strictTypeChecked` and
  `stylisticTypeChecked`, and Prettier for formatting.
- Vitest with one root configuration that treats each package as a project. Vite is declared
  explicitly because Vitest requires it as a peer.
- Changesets for versioning and commitlint for commit messages. There is no release workflow.

## Consequences

- TypeScript 7 is held back: it does not yet offer the stable programmatic API that typed linting and
  the comment check use, and typescript-eslint 8 requires a version below 6.1. Revisit when both
  support it. Renovate enforces the hold.
- ESLint and Prettier are more packages and slower than Biome.
- `examples/` and `spikes/` are outside lint, build and tests until a phase opts them in.

## Alternatives considered

- **Biome:** one fast binary, but its type-aware rules are younger. Rules such as
  `no-floating-promises` matter here, because an unhandled rejection in a fail-open SDK can crash the
  host process.
- **TypeScript 7 side by side with 6:** two compilers to keep consistent for a speed gain we do not
  need yet.
- **Git hooks:** convenient but bypassable, and one more dependency; CI is the authority.
