import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export interface TemporaryRepository {
  readonly path: string;
  git: (...args: string[]) => string;
  write: (relativePath: string, content: string) => void;
  remove: () => void;
}

export function createTemporaryRepository(): TemporaryRepository {
  const path = mkdtempSync(join(tmpdir(), "repsia-repo-checks-"));
  const git = (...args: string[]): string =>
    execFileSync("git", args, {
      cwd: path,
      encoding: "utf8",
      env: isolatedGitEnvironment(),
      stdio: ["ignore", "pipe", "pipe"],
    });
  git("init", "--quiet", "--initial-branch=main");
  git("config", "user.name", "Synthetic Author");
  git("config", "user.email", "author@example.com");
  git("config", "commit.gpgsign", "false");
  return {
    path,
    git,
    write: (relativePath, content) => {
      const target = join(path, relativePath);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
    },
    remove: () => {
      rmSync(path, { recursive: true, force: true });
    },
  };
}

function isolatedGitEnvironment(): NodeJS.ProcessEnv {
  return { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
}
