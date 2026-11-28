import { spawnSync } from "node:child_process";
import { unlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createTemporaryRepository,
  type TemporaryRepository,
} from "../support/temporary-repository.ts";

const cli = fileURLToPath(new URL("../../src/secrets/cli.ts", import.meta.url));
const binaryContent = "\u0000\u0001\u0002synthetic";

let repository: TemporaryRepository;

const run = (cwd = repository.path) =>
  spawnSync(process.execPath, [cli], { cwd, encoding: "utf8" });

const commitFile = (path: string, content = binaryContent): void => {
  repository.write(path, content);
  repository.git("add", "--force", path);
  repository.git("commit", "--quiet", "-m", `chore: add ${path}`);
};

describe("check:secret-files command", () => {
  beforeEach(() => {
    repository = createTemporaryRepository();
    commitFile("README.md", "synthetic\n");
  });

  afterEach(() => {
    repository.remove();
  });

  it.each([
    ".env",
    ".env.local",
    ".envrc",
    "services/api/.env.production",
    "store.p12",
    "certs/STORE.PFX",
    "release.jks",
    "release.keystore",
    "server.pem",
    "server.key",
    "home/id_rsa",
    "id_ed25519",
    "key with space é.p12",
  ])("exits 1 and names the committed file %s", (path) => {
    commitFile(path);

    const result = run();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(path);
  });

  it.each([
    ".env.example",
    "docs/environment.md",
    "src/env.ts",
    "id_rsa.pub",
    "monkey.ts",
    "keys.md",
  ])("accepts %s", (path) => {
    commitFile(path);

    expect(run().status).toBe(0);
  });

  it("reports a key file that a later commit deleted", () => {
    commitFile("store.p12");
    unlinkSync(`${repository.path}/store.p12`);
    repository.git("commit", "--quiet", "--all", "-m", "chore: remove the store");

    expect(run().stderr).toContain("store.p12");
  });

  it("reports a key file introduced by a merge commit", () => {
    repository.git("switch", "--quiet", "--create", "topic");
    commitFile("topic.md", "synthetic\n");
    repository.git("switch", "--quiet", "main");
    commitFile("main.md", "synthetic\n");
    repository.git("merge", "--quiet", "--no-ff", "--no-commit", "topic");
    commitFile("store.p12");

    expect(run().stderr).toContain("store.p12");
  });

  it("exits 2 on a shallow clone, whose history is incomplete", () => {
    commitFile("second.md", "synthetic\n");
    repository.git("clone", "--quiet", "--depth=1", `file://${repository.path}`, "shallow");

    expect(run(`${repository.path}/shallow`).status).toBe(2);
  });

  it("exits 2 outside a repository", () => {
    expect(run("/").status).toBe(2);
  });
});
