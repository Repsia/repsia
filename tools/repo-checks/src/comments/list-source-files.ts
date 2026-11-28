import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { extname, join, relative } from "node:path";

const sourceExtensions = new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"]);

const commentFixturesDirectory = "tools/repo-checks/test/fixtures/";

export function isSourceFile(path: string): boolean {
  return sourceExtensions.has(extname(path));
}

export function listRepositorySourceFiles(workingDirectory: string): string[] {
  const root = git(workingDirectory, "rev-parse", "--show-toplevel").trimEnd();
  return git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard")
    .split("\0")
    .filter((path) => isSourceFile(path) && !path.startsWith(commentFixturesDirectory))
    .map((path) => join(root, path))
    .filter((path) => existsSync(path))
    .map((path) => relative(workingDirectory, path));
}

function git(workingDirectory: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd: workingDirectory,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}
