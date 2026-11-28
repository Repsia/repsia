import { findSecretFiles } from "./find-secret-files.ts";

const exitCodes = { clean: 0, secretFilesFound: 1, unableToCheck: 2 } as const;

function checkSecretFiles(): number {
  return report(findSecretFiles(process.cwd()));
}

function report(paths: string[]): number {
  if (paths.length === 0) {
    console.log("No environment or key files in the history.");
    return exitCodes.clean;
  }
  for (const path of paths) {
    console.error(`Committed environment or key file: ${path}`);
  }
  console.error("Remove it from history and rotate every credential it held.");
  return exitCodes.secretFilesFound;
}

try {
  process.exitCode = checkSecretFiles();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = exitCodes.unableToCheck;
}
