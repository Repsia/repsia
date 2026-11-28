import { extname } from "node:path";
import ts from "typescript";

export interface ForbiddenComment {
  readonly file: string;
  readonly line: number;
  readonly text: string;
}

interface SourceScan {
  readonly commentRanges: ReadonlyMap<number, ts.CommentRange>;
  readonly jsxTextNodes: readonly ts.Node[];
}

const describedExpectErrorDirective = /^\/\/ @ts-expect-error: \S.{8,}\S\s*$/;
const typeCheckedExtensions = new Set([".ts", ".tsx", ".mts", ".cts"]);

export function findForbiddenComments(sourceText: string, fileName: string): ForbiddenComment[] {
  const sourceFile = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true);
  assertParsable(sourceFile);
  const { commentRanges, jsxTextNodes } = scanSourceFile(sourceFile);
  return [...commentRanges.values()]
    .filter((range) => !jsxTextNodes.some((node) => startsInside(range, node)))
    .filter((range) => !isAllowedDirective(sourceFile, range))
    .sort((first, second) => first.pos - second.pos)
    .map((range) => describeComment(sourceFile, range));
}

function assertParsable(sourceFile: ts.SourceFile): void {
  const program = ts.createProgram([], { allowJs: true, noLib: true, types: [] });
  const [syntaxError] = program.getSyntacticDiagnostics(sourceFile);
  if (syntaxError !== undefined) {
    const reason = ts.flattenDiagnosticMessageText(syntaxError.messageText, " ");
    throw new Error(`Cannot parse ${sourceFile.fileName}: ${reason}`);
  }
}

function scanSourceFile(sourceFile: ts.SourceFile): SourceScan {
  const commentRanges = new Map<number, ts.CommentRange>();
  const jsxTextNodes: ts.Node[] = [];
  const visit = (node: ts.Node): void => {
    for (const range of commentRangesAround(sourceFile.text, node)) {
      commentRanges.set(range.pos, range);
    }
    if (node.kind === ts.SyntaxKind.JsxText) {
      jsxTextNodes.push(node);
    }
    if (!ts.isJSDoc(node)) {
      node.getChildren(sourceFile).forEach(visit);
    }
  };
  visit(sourceFile);
  return { commentRanges, jsxTextNodes };
}

function commentRangesAround(sourceText: string, node: ts.Node): ts.CommentRange[] {
  return [
    ...(ts.getLeadingCommentRanges(sourceText, node.pos) ?? []),
    ...(ts.getTrailingCommentRanges(sourceText, node.end) ?? []),
  ];
}

function startsInside(range: ts.CommentRange, node: ts.Node): boolean {
  return range.pos >= node.pos && range.pos < node.end;
}

function isAllowedDirective(sourceFile: ts.SourceFile, range: ts.CommentRange): boolean {
  return (
    typeCheckedExtensions.has(extname(sourceFile.fileName)) &&
    startsItsLine(sourceFile.text, range) &&
    describedExpectErrorDirective.test(sourceFile.text.slice(range.pos, range.end))
  );
}

function startsItsLine(sourceText: string, range: ts.CommentRange): boolean {
  const lineStart = sourceText.lastIndexOf("\n", range.pos) + 1;
  return sourceText.slice(lineStart, range.pos).trim() === "";
}

function describeComment(sourceFile: ts.SourceFile, range: ts.CommentRange): ForbiddenComment {
  const [firstLine = ""] = sourceFile.text.slice(range.pos, range.end).split("\n");
  return {
    file: sourceFile.fileName,
    line: sourceFile.getLineAndCharacterOfPosition(range.pos).line + 1,
    text: firstLine.trimEnd(),
  };
}
