# Repsia

Test a pull request against real production requests, scrubbed of personal data, before you merge it.

Repsia lets a coding agent or a developer replay a pool of sampled, PII-scrubbed production requests
against the `base` and `head` builds of a Node service, with no real side effects, and compare what
each build would have persisted. The result is a verdict delivered through a CLI and an MCP server.

> **Status: contract and example application.** The [contract specification](docs/spec/overview.md)
> exists, and the [example quote-service](examples/quote-service/README.md) is the application Repsia
> will be demonstrated on. Nothing else described below is implemented, and nothing is published yet.

## How it is meant to work

1. A Node SDK samples production traffic, scrubs it inside the process and exports it to a pool.
2. A window freezes a snapshot of that pool and boots `base` and `head` in git worktrees.
3. Both receive the same requests. Database writes are rolled back, outbound HTTP is answered from
   the recording, events are captured and never published, and outbound network is denied by default.
4. A 3-way diff (production recording, `base`, `head`) over the persisted entities yields the verdict.

Security is the main feature, because the tool moves production data. See the
[architecture overview](docs/architecture/overview.md) and the [threat model](docs/threat-model.md).

## Develop

Requires Node 26 for development (22.22 or newer works) and the pnpm version pinned in
`package.json`.

```sh
nvm install
npm install --global "pnpm@$(node -p 'require("./package.json").packageManager.split("@")[1]')"
pnpm install --frozen-lockfile
pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:comments
```

See [CONTRIBUTING.md](CONTRIBUTING.md). Report vulnerabilities as described in
[SECURITY.md](SECURITY.md).

## License

[Apache-2.0](LICENSE)
