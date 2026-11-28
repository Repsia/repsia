# Contributing to Repsia

By participating you agree to follow the [code of conduct](CODE_OF_CONDUCT.md).
Report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## Setup

Follow the commands in [README.md](README.md#develop). Repository conventions live in
[CLAUDE.md](CLAUDE.md) and apply to people and coding agents alike.

## Developer Certificate of Origin

Every commit must be signed off, which certifies the
[Developer Certificate of Origin 1.1](https://developercertificate.org/):

```sh
git commit --signoff
```

The `Signed-off-by` email must equal the commit author email. To sign off commits you already made,
run `git rebase --signoff origin/main`. The check ignores merge commits.

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org/): for example
`feat(pool): reject expired tokens`. Keep body lines within 100 characters and keep commits small.

Check your branch before pushing:

```sh
pnpm check:commits --from origin/main
pnpm check:dco origin/main..HEAD
```

## Pull requests

1. Branch from an up-to-date `main`.
2. Run `pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:comments`.
3. Add a changeset with `pnpm changeset` when a publishable package changes.
4. Record every relevant decision as an [ADR](docs/adr/0000-template.md).
5. List every new dependency and why it is needed in the pull request.

Never include secrets, credentials or real data, in code, fixtures, issues or logs.

## Decision records

Copy `docs/adr/0000-template.md` to the next free number, keep it short, and open it in the same pull
request as the change it explains. An accepted ADR is not rewritten; a new one supersedes it.

## Branch protection for `main`

Maintainers must configure a ruleset for `main` with these requirements:

- Changes arrive only through pull requests; no direct pushes, force pushes or deletion.
- At least one approving review, including a code owner, once the project has a second maintainer.
- Branches are up to date before merging and every conversation is resolved.
- Rebase merge is the only enabled merge method, so the linted and signed-off commits land unchanged.
- No bypass for administrators.
- These status checks are required:
  - `Validate (Node 22)`
  - `Validate (Node 24)`
  - `Validate (Node 26)`
  - `Commit messages`
  - `Developer Certificate of Origin`
  - `Analyze (javascript-typescript)`
  - `Analyze (actions)`
  - `Dependency review`
  - `Gitleaks`

## Repository settings for maintainers

These cannot be set from files in the repository:

- Enable private vulnerability reporting.
- Enable the dependency graph, which the dependency review check needs.
- Enable secret scanning and push protection.
- Require actions to be pinned to a full-length commit SHA.
- Set the default workflow token permissions to read-only.
- Require approval before workflows run for first-time contributors.
- Install the Renovate app, which reads `renovate.json`.
- Require two-factor authentication for the organisation.
