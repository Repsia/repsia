import type { Scenario } from "../scenarios/scenario.ts";
import type { LimitProbe } from "./limits.ts";
import type { LoadResult } from "./load.ts";
import type { Cell } from "./run-scenario.ts";

const approachIds = ["A", "B", "C"] as const;

function renderTable(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const widths = headers.map((header, column) =>
    Math.max(header.length, ...rows.map((row) => row[column]?.length ?? 0)),
  );
  const line = (cells: readonly string[]) =>
    `| ${cells.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join(" | ")} |`;
  const separator = widths.map((width) => "-".repeat(width));
  return [line(headers), line(separator), ...rows.map(line)].join("\n");
}

export function renderPersisted(cells: readonly Cell[], recommended: Cell["approach"]): string {
  const rank = (cell: Cell) => (cell.approach === recommended ? 0 : 1);
  const rows = cells
    .filter((cell) => cell.verdict === "PERSISTED")
    .toSorted((first, second) => rank(first) - rank(second))
    .map((cell) => [cell.approach, cell.scenario.id, cell.detail]);
  return rows.length === 0 ? "none" : renderTable(["Approach", "Scenario", "Evidence"], rows);
}

export function renderLimits(probes: readonly LimitProbe[]): string {
  return renderTable(
    ["Question", "Transaction"],
    probes.map((probe) => [probe.question, probe.observed]),
  );
}

export function renderMatrix(scenarios: readonly Scenario[], cells: readonly Cell[]): string {
  const rows = scenarios.map((scenario) => [
    scenario.id,
    ...approachIds.map(
      (approach) =>
        cells.find((cell) => cell.scenario === scenario && cell.approach === approach)?.verdict ??
        "n/a",
    ),
    scenario.title,
  ]);
  return renderTable(["Scenario", ...approachIds, "What is checked"], rows);
}

export function renderDetails(cells: readonly Cell[]): string {
  const rows = cells.map((cell) => [cell.scenario.id, cell.approach, cell.verdict, cell.detail]);
  return renderTable(["Scenario", "Approach", "Verdict", "Observed"], rows);
}

export function renderLoad(results: readonly LoadResult[]): string {
  const rows = results.map((result) => [
    result.approach,
    result.workload,
    String(result.poolSize),
    `${String(result.correct)}/${String(result.requests)}`,
    String(result.wallMs),
    String(result.p50Ms),
    String(result.p95Ms),
    result.persisted.length === 0 ? "identical" : `CHANGED ${result.persisted.join(",")}`,
    String(result.sequenceValuesConsumed),
  ]);
  const headers = ["Approach", "Workload", "Pool", "Correct", "Wall ms", "p50 ms", "p95 ms"];
  return renderTable([...headers, "Rows after", "Sequence values consumed"], rows);
}
