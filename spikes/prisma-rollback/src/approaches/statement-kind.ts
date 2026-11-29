export type StatementKind =
  "begin" | "commit" | "rollback" | "nested-savepoint" | "isolation" | "forbidden" | "statement";

const transactionControlWords = new Set([
  "ABORT",
  "BEGIN",
  "COMMIT",
  "DISCARD",
  "END",
  "PREPARE",
  "RELEASE",
  "ROLLBACK",
  "SAVEPOINT",
  "START",
]);

const prismaSavepoint = /^(SAVEPOINT|RELEASE SAVEPOINT|ROLLBACK TO SAVEPOINT) PRISMA_SP_\d+$/;
const isolationLevel = /^SET TRANSACTION ISOLATION LEVEL [A-Z ]+$/;
const sessionTransactionSetting = /^SET (SESSION CHARACTERISTICS|TRANSACTION)\b/;

export function classifyStatement(sql: string): StatementKind {
  const statement = normalize(skipLeadingNoise(sql));
  if (statement === "BEGIN") return "begin";
  if (statement === "COMMIT") return "commit";
  if (statement === "ROLLBACK") return "rollback";
  if (prismaSavepoint.test(statement)) return "nested-savepoint";
  if (isolationLevel.test(statement)) return "isolation";
  const [firstWord = ""] = statement.split(/[^A-Z_]/, 1);
  const controlsTransaction =
    transactionControlWords.has(firstWord) || sessionTransactionSetting.test(statement);
  return controlsTransaction ? "forbidden" : "statement";
}

function normalize(statement: string): string {
  return statement
    .replace(/[\s;]+$/, "")
    .replace(/\s+/g, " ")
    .toUpperCase();
}

function skipLeadingNoise(sql: string): string {
  let position = 0;
  for (;;) {
    const next = endOfNoise(sql, position);
    if (next === position) return sql.slice(position);
    position = next;
  }
}

function endOfNoise(sql: string, position: number): number {
  if (/[\s;]/.test(sql.charAt(position))) return position + 1;
  if (sql.startsWith("--", position)) return endOfLine(sql, position);
  if (sql.startsWith("/*", position)) return endOfBlockComment(sql, position);
  return position;
}

function endOfLine(sql: string, position: number): number {
  const newline = sql.slice(position).search(/[\r\n]/);
  return newline === -1 ? sql.length : position + newline;
}

function endOfBlockComment(sql: string, position: number): number {
  let depth = 0;
  for (let index = position; index < sql.length; index += 1) {
    if (sql.startsWith("/*", index)) {
      depth += 1;
      index += 1;
    } else if (sql.startsWith("*/", index)) {
      depth -= 1;
      index += 1;
      if (depth === 0) return index + 1;
    }
  }
  return sql.length;
}
