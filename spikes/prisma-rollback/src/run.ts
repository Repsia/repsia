import { approaches, recommendedApproach } from "./approaches/all-approaches.ts";
import { startPostgresServer } from "./database/postgres-server.ts";
import { probeTransactionLimits } from "./report/limits.ts";
import { runLoad, type LoadResult } from "./report/load.ts";
import {
  renderDetails,
  renderLimits,
  renderLoad,
  renderMatrix,
  renderPersisted,
} from "./report/matrix.ts";
import { runScenario, type Cell } from "./report/run-scenario.ts";
import { escapeScenarios } from "./scenarios/escapes.ts";
import { failureScenarios } from "./scenarios/failures.ts";
import { fidelityScenarios } from "./scenarios/fidelity.ts";
import { queryPathScenarios } from "./scenarios/query-paths.ts";
import { residueScenarios } from "./scenarios/residue.ts";

const scenarios = [
  ...queryPathScenarios,
  ...escapeScenarios,
  ...failureScenarios,
  ...fidelityScenarios,
  ...residueScenarios,
];
const poolSizes = [5, 10, 25, 50, 90];
const hotRowPoolSize = 10;

function brokenExpectations(cells: readonly Cell[], load: readonly LoadResult[]): string[] {
  const unexpectedCells = cells
    .filter((cell) => cell.approach === recommendedApproach)
    .filter(
      (cell) =>
        (cell.verdict === "PERSISTED" && cell.scenario.knownResidualWrite !== true) ||
        (cell.verdict === "FAIL" && cell.scenario.knownGapOfRecommended !== true),
    )
    .map((cell) => `${cell.scenario.id}: ${cell.verdict}, ${cell.detail}`);
  const unexpectedLoad = load
    .filter((result) => result.approach === recommendedApproach)
    .filter((result) => result.persisted.length > 0 || result.correct !== result.requests)
    .map((result) => `load ${result.workload} with pool ${String(result.poolSize)}`);
  return [...unexpectedCells, ...unexpectedLoad];
}

function print(title: string, body: string): void {
  process.stdout.write(`\n## ${title}\n\n${body}\n`);
}

const server = await startPostgresServer();
try {
  const cells: Cell[] = [];
  for (const scenario of scenarios) {
    for (const approach of approaches) {
      if (scenario.onlyFor?.includes(approach.id) === false) continue;
      cells.push(await runScenario(server, approach, scenario));
    }
  }
  const load: LoadResult[] = [];
  for (const approach of approaches) {
    for (const poolSize of poolSizes) {
      load.push(await runLoad(server, approach, "independent rows", poolSize));
    }
    load.push(await runLoad(server, approach, "one hot row", hotRowPoolSize));
  }
  const limits = await probeTransactionLimits(server);
  print("Persisted writes (blockers)", renderPersisted(cells, recommendedApproach));
  print("Approaches", approaches.map((one) => `${one.id}: ${one.title}`).join("\n"));
  print("Result matrix", renderMatrix(scenarios, cells));
  print("Observations", renderDetails(cells));
  print("Prisma interactive transaction limits", renderLimits(limits));
  print("100 concurrent write requests, one in four throwing", renderLoad(load));
  const [sample] = load.filter((result) => result.approach === recommendedApproach);
  print(
    "Row counts",
    `before: ${sample?.countsBefore ?? ""}\nafter:  ${sample?.countsAfter ?? ""}`,
  );
  const broken = brokenExpectations(cells, load);
  print(
    `Verdict for the recommended approach ${recommendedApproach}`,
    broken.length === 0
      ? "PASS: acceptance checks held; the only persisted writes are the documented residual ones"
      : broken.join("\n"),
  );
  process.exitCode = broken.length === 0 ? 0 : 1;
} finally {
  await server.stop();
}
