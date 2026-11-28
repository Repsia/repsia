import { execFileSync } from "node:child_process";

const environmentFile = /(^|\/)\.env(rc|\.[^/]*)?$/i;
const environmentTemplate = /(^|\/)\.env\.example$/;
const keyFile = /(\.(pem|key|p12|pfx|jks|keystore)|(^|\/)id_(rsa|dsa|ecdsa|ed25519))$/i;

export function findSecretFiles(repositoryPath: string): string[] {
  assertCompleteHistory(repositoryPath);
  return [...new Set(listCommittedPaths(repositoryPath).filter(isSecretFile))].sort();
}

function isSecretFile(path: string): boolean {
  if (environmentTemplate.test(path)) {
    return false;
  }
  return environmentFile.test(path) || keyFile.test(path);
}

function assertCompleteHistory(repositoryPath: string): void {
  if (git(repositoryPath, "rev-parse", "--is-shallow-repository").trim() !== "false") {
    throw new Error("The history is shallow; fetch it completely before checking it");
  }
}

function listCommittedPaths(repositoryPath: string): string[] {
  return git(
    repositoryPath,
    "log",
    "--root",
    "--diff-merges=separate",
    "--no-renames",
    "--diff-filter=AMT",
    "--name-only",
    "--format=",
    "-z",
    "HEAD",
  )
    .split("\0")
    .map((path) => path.replace(/^\n+/, ""));
}

function git(repositoryPath: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd: repositoryPath,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
}
