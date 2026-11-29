# Repsia repository conventions

Repsia tests a pull request against PII-scrubbed production requests. Read
`docs/architecture/overview.md`, `docs/threat-model.md` and `docs/adr/` before changing anything.

## Commands

| Task                             | Command                                   |
| -------------------------------- | ----------------------------------------- |
| Install                          | `pnpm install --frozen-lockfile`          |
| Lint and format check            | `pnpm lint`                               |
| Apply formatting                 | `pnpm format`                             |
| Type check                       | `pnpm typecheck`                          |
| Test everything                  | `pnpm test`                               |
| Test one package                 | `pnpm --filter <name> test`               |
| Build                            | `pnpm build`                              |
| Reject comments                  | `pnpm check:comments`                     |
| Check commit messages            | `pnpm check:commits --from origin/main`   |
| Check sign-offs                  | `pnpm check:dco origin/main..HEAD`        |
| Reject environment and key files | `pnpm check:secret-files`                 |
| Add a changeset                  | `pnpm changeset`                          |
| Regenerate contract code         | `pnpm --filter @repsia/spec generate`     |
| Lint the pool API                | `pnpm --filter @repsia/spec lint:openapi` |

Before finishing any work, this must pass from the root:

```sh
pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:comments
```

## Code

- No comments in JavaScript or TypeScript. Use descriptive English names, short single-purpose
  functions and types that express intent. If something seems to need a comment, rename or extract.
  The reason goes in an ADR, the commit message or the pull request. The only exception is
  `// @ts-expect-error: <at least 10 characters>`.
- Simple code over clever code. No speculative abstractions.
- Dependencies are minimal and justified; list every new one in the pull request.
- Everything in the repository is written in English.

## Naming

- Packages are `@repsia/<name>`; product packages live in `packages/`, internal tooling in `tools/`.
- Files and directories are `kebab-case`. Types are `PascalCase`; values and functions are
  `camelCase`; environment variables are `REPSIA_*`.
- Names say what a thing is or does. Avoid abbreviations and catch-all modules such as `utils`.

## Adding a package

1. Create `packages/<name>` with a `package.json` that has a `test` script of `vitest run`.
2. Add `tsconfig.json` (references only), `tsconfig.build.json` (`src`) and `tsconfig.test.json`
   (`test`), copying `tools/repo-checks`.
3. Reference it from the root `tsconfig.json` and `tsconfig.build.json`.

`examples/` and `spikes/` are private workspace packages outside the build, lint and test runs. The
comment rule still applies to them.

## Testing

- Write the failing test first. Tests live in `test/`, next to `src/`, and are named `*.test.ts`.
- Test behaviour through real collaborators; mock only what cannot run locally.
- Integration tests are required wherever there is I/O, and contract tests against `@repsia/spec`
  fixtures at every package boundary once the contract exists.
- Target 85% line coverage on new library code, without writing tests only to move the number.

## Contract first

`@repsia/spec` is the single source of truth for everything that crosses a package or process
boundary. Change the contract, its fixtures and its documentation before the code that depends on it.
Packages do not import each other's internals and do not redefine contract types.

## Decisions

Record each relevant decision as a short ADR from `docs/adr/0000-template.md`.

## Security rules

- No secrets and no real data anywhere. Fixtures are synthetic.
- Captured values are untrusted input, including when an LLM will read them.
- Never log payloads, credentials or personal data.
- The SDK fails open in production and never alters or delays a response.
- Replay fails closed: without every guard satisfied, it does not start.
- Raw data never leaves the production process.
- GitHub Actions and container images are pinned by digest, workflows start with `permissions: {}`,
  and `pull_request_target` is not used.

## Git

- Branch from an up-to-date `main`; never push to `main` directly.
- Small Conventional Commits, signed off with `git commit -s`, body lines within 100 characters.
- Open a pull request and leave merging to a maintainer.
