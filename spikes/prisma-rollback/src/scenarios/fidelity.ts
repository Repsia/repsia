import { setTimeout as delay } from "node:timers/promises";
import { customerExists, readOrderOutcome } from "../service/outcome-reader.ts";
import { createOrder } from "../service/write-paths.ts";
import {
  attempt,
  barrier,
  inRequest,
  observed,
  type Scenario,
  type ScenarioContext,
} from "./scenario.ts";

function concurrently<Value>(
  context: ScenarioContext,
  count: number,
  handle: (reference: string) => Promise<Value>,
) {
  return Promise.all(
    Array.from({ length: count }, (_, index) =>
      context.runtime.replay(() => handle(`SYN-C${String(index)}`)),
    ),
  );
}

export const fidelityScenarios: readonly Scenario[] = [
  {
    id: "request-isolation",
    title: "Concurrent requests do not see each other's writes",
    async run(context) {
      const bothWrote = barrier(2);
      const runs = await concurrently(context, 2, async (reference) => {
        await createOrder(context.runtime.client, reference);
        await bothWrote();
        return context.runtime.client.order.count();
      });
      const counts = runs.map((run) => (run.status === "completed" ? run.value : -1)).join(",");
      return observed(counts === "2,2", `orders seen per request=${counts}`);
    },
  },
  {
    id: "concurrent-find-unique",
    title: "Concurrent findUnique calls read their own request's rows",
    async run(context) {
      const allWrote = barrier(10);
      const runs = await concurrently(context, 10, async (reference) => {
        await createOrder(context.runtime.client, reference);
        await allWrote();
        const outcome = await readOrderOutcome(context.runtime.client, reference);
        return outcome?.reference === reference;
      });
      const correct = runs.filter((run) => run.status === "completed" && run.value).length;
      return observed(correct === 10, `requests that read their own order=${String(correct)}/10`);
    },
  },
  {
    id: "parallel-transactions",
    title: "Two app transactions in parallel inside one request",
    async run(context) {
      const { client } = context.runtime;
      const names = ["synthetic-p1", "synthetic-p2", "synthetic-q"];
      const visible = await inRequest(context, async () => {
        const keeping = client.$transaction(async (transaction) => {
          await transaction.customer.create({ data: { name: "synthetic-p1" } });
          await delay(80);
          await transaction.customer.create({ data: { name: "synthetic-p2" } });
        });
        const failing = client.$transaction(async (transaction) => {
          await transaction.customer.create({ data: { name: "synthetic-q" } });
          await delay(20);
          throw new Error("synthetic failure");
        });
        await Promise.allSettled([keeping, failing]);
        const found = [];
        for (const name of names) {
          if (await customerExists(client, name)) found.push(name);
        }
        return found.join(",");
      });
      return observed(visible === "synthetic-p1,synthetic-p2", `visible=${visible}`);
    },
  },
  {
    id: "global-client-in-callback",
    title: "Global client used inside a transaction callback does not deadlock",
    async run(context) {
      const { client } = context.runtime;
      const run = await context.runtime.replay(() =>
        client.$transaction(async (transaction) => {
          await transaction.customer.create({ data: { name: "synthetic-inside" } });
          return client.customer.count();
        }),
      );
      return observed(run.status === "completed", `request ${run.status}`);
    },
  },
  {
    id: "independent-transaction-in-callback",
    title: "Independent client.$transaction opened inside a transaction callback",
    knownGapOfRecommended: true,
    async run(context) {
      const { client } = context.runtime;
      const run = await context.runtime.replay(() =>
        client.$transaction(() => client.$transaction((other) => other.customer.count())),
      );
      return observed(run.status === "completed", `request ${run.status}`);
    },
  },
  {
    id: "same-key-contention",
    title: "Concurrent requests writing one unique key do not wait for each other",
    knownGapOfRecommended: true,
    async run(context) {
      const started = performance.now();
      const runs = await concurrently(context, 2, async () => {
        await createOrder(context.runtime.client, "SYN-SAME-KEY");
        await delay(500);
      });
      const elapsed = Math.round(performance.now() - started);
      const completed = runs.filter((run) => run.status === "completed").length;
      return observed(
        completed === 2 && elapsed < 900,
        `completed=${String(completed)}/2 in ${String(elapsed)} ms (500 ms of work each)`,
      );
    },
  },
  {
    id: "deferred-constraint",
    title: "A deferred constraint violation is reported like at commit",
    knownGapOfRecommended: true,
    async run(context) {
      const { client } = context.runtime;
      const write = await inRequest(context, () =>
        attempt(() =>
          client.$transaction((transaction) =>
            transaction.auditEntry.createMany({ data: [{ orderId: 999_999, action: "orphan" }] }),
          ),
        ),
      );
      return observed(write === "rejected", `orphan row ${write}; production fails at COMMIT`);
    },
  },
];
