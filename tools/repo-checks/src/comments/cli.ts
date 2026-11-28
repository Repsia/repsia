import { readFileSync, realpathSync } from "node:fs";
import { findForbiddenComments, type ForbiddenComment } from "./find-comments.ts";
import { isSourceFile, listRepositorySourceFiles } from "./list-source-files.ts";

const exitCodes = { clean: 0, commentsFound: 1, unableToCheck: 2 } as const;

function checkComments(requestedPaths: string[]): number {
  const workingDirectory = realpathSync(process.cwd());
  const paths =
    requestedPaths.length > 0 ? requestedPaths : listRepositorySourceFiles(workingDirectory);
  if (paths.length === 0) {
    throw new Error("No source files to check");
  }
  return report(paths.flatMap(findCommentsInFile), paths.length);
}

function findCommentsInFile(path: string): ForbiddenComment[] {
  if (!isSourceFile(path)) {
    throw new Error(`Not a JavaScript or TypeScript file: ${path}`);
  }
  return findForbiddenComments(readFileSync(path, "utf8"), path);
}

function report(comments: ForbiddenComment[], checkedFileCount: number): number {
  if (comments.length === 0) {
    console.log(`No forbidden comments in ${String(checkedFileCount)} file(s).`);
    return exitCodes.clean;
  }
  for (const { file, line, text } of comments) {
    console.error(`${file}:${String(line)}: ${text}`);
  }
  console.error(`Found ${String(comments.length)} forbidden comment(s).`);
  return exitCodes.commentsFound;
}

try {
  process.exitCode = checkComments(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = exitCodes.unableToCheck;
}
