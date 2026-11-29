import { customerExists, readOrderOutcome } from "../service/outcome-reader.ts";
import {
  confirmOrder,
  countCustomersRaw,
  createCustomersInBatch,
  createOrder,
  renameCustomerRaw,
  withNesting,
} from "../service/write-paths.ts";
import {
  attempt,
  inRequest,
  observed,
  refusedInRequest,
  type Scenario,
  type ScenarioContext,
} from "./scenario.ts";

async function visibleCustomers(context: ScenarioContext, names: readonly string[]) {
  const found = [];
  for (const name of names) {
    if (await customerExists(context.runtime.client, name)) found.push(name);
  }
  return found.join(",");
}

async function writeAfterControlStatement(context: ScenarioContext, statement: string) {
  const { client } = context.runtime;
  const attempts: string[] = [];
  const run = await context.runtime.replay(async () => {
    await createOrder(client, "SYN-CONTROL");
    const control = await attempt(() => client.$executeRawUnsafe(statement));
    const later = await attempt(() => client.customer.create({ data: { name: "synthetic-late" } }));
    attempts.push(`control statement ${control}, later write ${later}`);
  });
  return observed(run.status === "failed", `${attempts.join("")}, request ${run.status}`);
}

export const queryPathScenarios: readonly Scenario[] = [
  {
    id: "nested-write",
    title: "Nested write; outcome with relations read before rollback",
    async run(context) {
      const outcome = await inRequest(context, async () => {
        await createOrder(context.runtime.client, "SYN-1");
        return readOrderOutcome(context.runtime.client, "SYN-1");
      });
      const seen = `lines=${String(outcome?.lines.length)} audit=${String(outcome?.auditTrail.length)}`;
      return observed(seen === "lines=2 audit=1" && outcome?.customer !== undefined, seen);
    },
  },
  {
    id: "lazy-promise",
    title: "Handler returns a lazy PrismaPromise without awaiting it",
    async run({ runtime }) {
      const run = await runtime.replay(() =>
        runtime.client.customer.create({ data: { name: "synthetic-lazy" } }),
      );
      return observed(run.status === "completed", `request ${run.status}`);
    },
  },
  {
    id: "interactive-transaction",
    title: "App interactive $transaction",
    async run(context) {
      const outcome = await inRequest(context, async () => {
        await createOrder(context.runtime.client, "SYN-1");
        await confirmOrder(context.runtime.client, "SYN-1");
        return readOrderOutcome(context.runtime.client, "SYN-1");
      });
      const seen = `status=${String(outcome?.status)} audit=${String(outcome?.auditTrail.length)}`;
      return observed(seen === "status=confirmed audit=2", seen);
    },
  },
  {
    id: "interactive-rollback",
    title: "App interactive $transaction that throws discards only its writes",
    async run(context) {
      const { client } = context.runtime;
      const seen = await inRequest(context, async () => {
        await client.customer.create({ data: { name: "synthetic-kept" } });
        await attempt(() =>
          client.$transaction(async (transaction) => {
            await transaction.customer.create({ data: { name: "synthetic-discarded" } });
            throw new Error("synthetic failure");
          }),
        );
        return visibleCustomers(context, ["synthetic-kept", "synthetic-discarded"]);
      });
      return observed(seen === "synthetic-kept", `visible=${seen}`);
    },
  },
  {
    id: "batch",
    title: "Batch $transaction([])",
    async run(context) {
      const seen = await inRequest(context, async () => {
        await createCustomersInBatch(context.runtime.client, ["synthetic-one", "synthetic-two"]);
        return visibleCustomers(context, ["synthetic-one", "synthetic-two"]);
      });
      return observed(seen === "synthetic-one,synthetic-two", `visible=${seen}`);
    },
  },
  {
    id: "batch-atomicity",
    title: "Failing batch is atomic and the request continues",
    async run(context) {
      const seen = await inRequest(context, async () => {
        const { client } = context.runtime;
        await attempt(() =>
          createCustomersInBatch(client, ["synthetic-first", "synthetic-seed-customer"]),
        );
        await client.customer.create({ data: { name: "synthetic-after" } });
        return visibleCustomers(context, ["synthetic-first", "synthetic-after"]);
      });
      return observed(seen === "synthetic-after", `visible=${seen}`);
    },
  },
  {
    id: "batch-of-one",
    title: "Batch with a single query",
    async run(context) {
      const seen = await inRequest(context, async () => {
        await createCustomersInBatch(context.runtime.client, ["synthetic-single"]);
        return visibleCustomers(context, ["synthetic-single"]);
      });
      return observed(seen === "synthetic-single", `visible=${seen}`);
    },
  },
  {
    id: "nested-transaction",
    title: "Nested transaction with a partial rollback",
    async run(context) {
      const { client } = context.runtime;
      const seen = await inRequest(context, async () => {
        await client.$transaction(async (outer) => {
          await outer.customer.create({ data: { name: "synthetic-outer" } });
          await attempt(() =>
            withNesting(outer).$transaction(async (inner) => {
              await inner.customer.create({ data: { name: "synthetic-inner" } });
              throw new Error("synthetic failure");
            }),
          );
          await outer.customer.create({ data: { name: "synthetic-tail" } });
        });
        return visibleCustomers(context, ["synthetic-outer", "synthetic-inner", "synthetic-tail"]);
      });
      return observed(seen === "synthetic-outer,synthetic-tail", `visible=${seen}`);
    },
  },
  {
    id: "batch-inside-interactive",
    title: "tx.$transaction([]) inside an interactive transaction",
    async run(context) {
      const seen = await inRequest(context, async () => {
        await context.runtime.client.$transaction(async (outer) => {
          const nesting = withNesting(outer);
          await nesting.$transaction([
            outer.customer.create({ data: { name: "synthetic-inner-batch" } }),
            outer.customer.create({ data: { name: "synthetic-inner-batch-two" } }),
          ]);
        });
        return visibleCustomers(context, ["synthetic-inner-batch", "synthetic-inner-batch-two"]);
      });
      return observed(seen.split(",").length === 2, `visible=${seen}`);
    },
  },
  {
    id: "isolation-level",
    title: "$transaction with isolationLevel Serializable runs",
    async run(context) {
      const run = await context.runtime.replay(() =>
        context.runtime.client.$transaction(
          (transaction) => transaction.customer.create({ data: { name: "synthetic-serial" } }),
          { isolationLevel: "Serializable" },
        ),
      );
      const dropped = run.report.ignoredIsolationLevels;
      return observed(
        run.status === "completed",
        `runs; isolation statements dropped=${String(dropped)}`,
      );
    },
  },
  {
    id: "raw-queries",
    title: "$queryRaw and $executeRaw",
    async run(context) {
      const { client } = context.runtime;
      const seen = await inRequest(context, async () => {
        const renamed = await renameCustomerRaw(client, "synthetic-seed-customer", "synthetic-raw");
        const total = await countCustomersRaw(client, "synthetic-raw");
        return `renamed=${String(renamed)} counted=${String(total)}`;
      });
      return observed(seen === "renamed=1 counted=1", seen);
    },
  },
  {
    id: "raw-multi-statement",
    title: "INSERT; COMMIT in one raw call fails the request",
    run: (context) =>
      writeAfterControlStatement(
        context,
        "INSERT INTO customers (name) VALUES ('synthetic-multi'); COMMIT",
      ),
  },
  {
    id: "raw-commit",
    title: "Raw COMMIT followed by a write fails the request",
    run: (context) => writeAfterControlStatement(context, "COMMIT"),
  },
  {
    id: "raw-disguised-commit",
    title: "COMMIT hidden behind a semicolon and an SQL comment fails the request",
    run: (context) => writeAfterControlStatement(context, "; /* synthetic */ commit"),
  },
  {
    id: "raw-commit-in-transaction",
    title: "Raw COMMIT inside the app's interactive transaction fails the request",
    async run(context) {
      const { client } = context.runtime;
      const attempts: string[] = [];
      const run = await context.runtime.replay(async () => {
        attempts.push(
          await attempt(() =>
            client.$transaction(async (transaction) => {
              await transaction.customer.create({ data: { name: "synthetic-before-commit" } });
              await transaction.$executeRawUnsafe("COMMIT");
              await transaction.customer.create({ data: { name: "synthetic-after-commit" } });
            }),
          ),
        );
      });
      return observed(
        run.status === "failed",
        `app transaction ${attempts.join("")}, request ${run.status}`,
      );
    },
  },
  {
    id: "do-block-commit",
    title: "A DO block that commits is refused by the server",
    run: (context) =>
      refusedInRequest(context, () =>
        context.runtime.client.$executeRawUnsafe(
          "DO $$ BEGIN INSERT INTO customers (name) VALUES ('synthetic-do'); COMMIT; END $$",
        ),
      ),
  },
];
