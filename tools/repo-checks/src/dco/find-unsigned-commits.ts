import { execFileSync } from "node:child_process";

export interface UnsignedCommit {
  readonly hash: string;
  readonly authorEmail: string;
  readonly subject: string;
}

interface Commit extends UnsignedCommit {
  readonly signOffs: readonly string[];
}

const revisionRange = /^(?<base>[^-.\s][^\s]*?)\.\.(?<head>[^-.\s][^\s]*)$/;
const trailerEmail = /<(?<email>[^<>]+)>\s*$/;
const trailerSeparator = "\u001f";
const commitFormat = "%H%x00%ae%x00%s%x00%(trailers:key=Signed-off-by,valueonly,separator=%x1f)";
const fieldsPerCommit = 4;

export function findUnsignedCommits(repositoryPath: string, range: string): UnsignedCommit[] {
  assertNonEmptyRange(repositoryPath, range);
  return readNonMergeCommits(repositoryPath, range)
    .filter((commit) => !isSignedOffByAuthor(commit))
    .map(({ hash, authorEmail, subject }) => ({ hash, authorEmail, subject }));
}

function assertNonEmptyRange(repositoryPath: string, range: string): void {
  if (!revisionRange.test(range)) {
    throw new Error(`Expected a revision range such as base..head, received "${range}"`);
  }
  const commitCount = git(repositoryPath, "rev-list", "--count", "--end-of-options", range);
  if (Number(commitCount) === 0) {
    throw new Error(`The range "${range}" contains no commits`);
  }
}

function readNonMergeCommits(repositoryPath: string, range: string): Commit[] {
  const output = git(
    repositoryPath,
    "log",
    "--no-merges",
    "-z",
    `--format=${commitFormat}`,
    "--end-of-options",
    range,
  );
  const fields = output === "" ? [] : output.split("\0");
  return Array.from({ length: Math.floor(fields.length / fieldsPerCommit) }, (_, index) =>
    toCommit(fields.slice(index * fieldsPerCommit, (index + 1) * fieldsPerCommit)),
  );
}

function toCommit([hash = "", authorEmail = "", subject = "", trailers = ""]: string[]): Commit {
  return { hash, authorEmail, subject, signOffs: trailers.split(trailerSeparator) };
}

function isSignedOffByAuthor({ authorEmail, signOffs }: Commit): boolean {
  const expected = authorEmail.toLowerCase();
  return signOffs.some(
    (signOff) => trailerEmail.exec(signOff)?.groups?.["email"]?.toLowerCase() === expected,
  );
}

function git(repositoryPath: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd: repositoryPath,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
}
