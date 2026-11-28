import { spawnSync } from "node:child_process";
import { unlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createTemporaryRepository,
  type TemporaryRepository,
} from "../support/temporary-repository.ts";

const cli = fileURLToPath(new URL("../../src/comments/cli.ts", import.meta.url));
const fixture = fileURLToPath(new URL("../fixtures/has-comment.ts", import.meta.url));
const clean = "export const a = 1;\n";
const commented = "export const a = 1; // no\n";

let repository: TemporaryRepository;

const run = (args: string[] = [], cwd = repository.path) =>
  spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8" });

describe("check:comments command", () => {
  beforeEach(() => {
    repository = createTemporaryRepository();
  });

  afterEach(() => {
    repository.remove();
  });

  it("exits 1 and points at the comment in the committed fixture", () => {
    const result = run([fixture]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("has-comment.ts:1: // this fixture must be rejected");
  });

  it("exits 0 when the repository has no comments", () => {
    repository.write("src/a.ts", clean);

    const result = run();

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("1 file");
  });

  it("exits 1 when a comment is added to a clean repository", () => {
    repository.write("src/a.ts", clean);
    repository.git("add", ".");
    expect(run().status).toBe(0);

    repository.write("src/a.ts", commented);
    const result = run();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("src/a.ts:1: // no");
  });

  it.each(["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"])(
    "scans untracked .%s files",
    (extension) => {
      repository.write(`spikes/a.${extension}`, commented);

      expect(run().stderr).toContain(`spikes/a.${extension}:1: // no`);
    },
  );

  it("scans the whole repository when started in a subdirectory", () => {
    repository.write("top.ts", commented);
    repository.write("nested/a.ts", clean);

    expect(run([], `${repository.path}/nested`).stderr).toContain("top.ts:1: // no");
  });

  it("skips ignored files, other file types and the comment fixtures", () => {
    repository.write(".gitignore", "dist/\n");
    repository.write("dist/a.js", commented);
    repository.write("notes.md", commented);
    repository.write("tools/repo-checks/test/fixtures/has-comment.ts", commented);
    repository.write("src/a.ts", clean);

    expect(run().status).toBe(0);
  });

  it("skips tracked files that were deleted from the working tree", () => {
    repository.write("kept.ts", clean);
    repository.write("deleted.ts", clean);
    repository.git("add", ".");
    unlinkSync(`${repository.path}/deleted.ts`);

    expect(run().status).toBe(0);
  });

  it.each([
    ["a missing path", ["missing.ts"]],
    ["an unsupported file type", ["notes.md"]],
  ])("exits 2 for %s", (_case, args) => {
    repository.write("notes.md", clean);

    expect(run(args).status).toBe(2);
  });

  it("exits 2 when there is nothing to scan", () => {
    expect(run().status).toBe(2);
  });
});
