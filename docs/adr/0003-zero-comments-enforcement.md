# ADR-0003: Enforcing the zero-comments rule

- Status: accepted
- Date: 2026-11-28
- Phase: F0

## Context

The project forbids comments in code so that names and types carry the meaning and rationale lives in
reviewable records. A rule that depends on reviewers erodes.

## Decision

`pnpm check:comments` parses every tracked or untracked, not ignored, `.ts`, `.tsx`, `.mts`, `.cts`,
`.js`, `.jsx`, `.mjs` and `.cjs` file with the TypeScript parser and fails on any comment. The one
exception is `// @ts-expect-error: <description of at least 10 characters>`, alone on its line in a
TypeScript file, because only there does the compiler give it a meaning. Shebang lines are not
comments. It exits 0 when clean, 1 on findings and 2 when it cannot check, including a file with a
syntax error (which covers HTML-like comments) and when there is nothing to check. The directory `tools/repo-checks/test/fixtures/` holds the file that proves the
check fails, and only explicit paths scan it.

## Consequences

- Lint suppression comments are impossible; change the code or the shared configuration.
- Triple-slash directives are rejected; use `types` in `tsconfig`.
- Generated code that is committed must be generated without comments, which the contract phase has
  to arrange.
- Other formats are not checked. In workflow files, the `# vX.Y.Z` note after a pinned action is kept
  on purpose: Renovate reads it to propose updates, and reviewers read it to know what the digest is.

## Alternatives considered

- **A lint rule:** needs a custom plugin and can be disabled by the comments it should reject.
- **The raw TypeScript scanner or a regular expression:** both misread template literals, regular
  expressions and JSX text.
