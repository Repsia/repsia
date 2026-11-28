import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createTemporaryRepository,
  type TemporaryRepository,
} from "../support/temporary-repository.ts";

const cli = fileURLToPath(new URL("../../src/dco/cli.ts", import.meta.url));

let repository: TemporaryRepository;

const run = (...args: string[]) =>
  spawnSync(process.execPath, [cli, ...args], { cwd: repository.path, encoding: "utf8" });

const commit = (...args: string[]): void => {
  repository.git("commit", "--quiet", "--allow-empty", ...args);
};

describe("check:dco command", () => {
  beforeEach(() => {
    repository = createTemporaryRepository();
    commit("-m", "chore: start");
    repository.git("tag", "base");
  });

  afterEach(() => {
    repository.remove();
  });

  it("exits 0 for a commit created with git commit --signoff", () => {
    commit("--signoff", "-m", "feat: signed");

    expect(run("base..HEAD").status).toBe(0);
  });

  it("exits 1 and names the commit that lacks a sign-off", () => {
    commit("-m", "feat: unsigned");

    const result = run("base..HEAD");

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("feat: unsigned");
    expect(result.stderr).toContain("git commit --signoff");
  });

  it.each([
    ["no range", []],
    ["two ranges", ["base..HEAD", "base..HEAD"]],
    ["an unknown revision", ["missing..HEAD"]],
  ])("exits 2 with %s", (_case, args) => {
    expect(run(...args).status).toBe(2);
  });
});
