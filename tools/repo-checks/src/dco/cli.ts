import { findUnsignedCommits, type UnsignedCommit } from "./find-unsigned-commits.ts";

const exitCodes = { signed: 0, unsignedCommitsFound: 1, unableToCheck: 2 } as const;

function checkSignOffs(args: string[]): number {
  const [range, ...extraArguments] = args;
  if (range === undefined || extraArguments.length > 0) {
    throw new Error("Usage: check:dco <base>..<head>");
  }
  return report(findUnsignedCommits(process.cwd(), range));
}

function report(unsignedCommits: UnsignedCommit[]): number {
  if (unsignedCommits.length === 0) {
    console.log("Every commit is signed off by its author.");
    return exitCodes.signed;
  }
  for (const { hash, authorEmail, subject } of unsignedCommits) {
    console.error(`${hash.slice(0, 12)} "${subject}" lacks a sign-off from ${authorEmail}`);
  }
  console.error("Sign each commit with: git commit --signoff");
  return exitCodes.unsignedCommitsFound;
}

try {
  process.exitCode = checkSignOffs(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = exitCodes.unableToCheck;
}
