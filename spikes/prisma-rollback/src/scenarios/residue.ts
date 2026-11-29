import { countHeldAdvisoryLocks, sequenceValue } from "../database/observations.ts";
import { createOrder } from "../service/write-paths.ts";
import { attempt, inRequest, observed, type Scenario } from "./scenario.ts";

export const residueScenarios: readonly Scenario[] = [
  {
    id: "sequence-advance",
    title: "Sequences are unchanged after rollback",
    async run(context) {
      const before = await sequenceValue(context.database, "orders_id_seq");
      await inRequest(context, () => createOrder(context.runtime.client, "SYN-SEQUENCE"));
      const after = await sequenceValue(context.database, "orders_id_seq");
      return {
        ok: true,
        residue: after !== before,
        detail: `orders_id_seq ${String(before)} -> ${String(after)}`,
      };
    },
  },
  {
    id: "setval",
    title: "setval cannot move a sequence",
    async run(context) {
      const call = await inRequest(context, () =>
        attempt(() =>
          context.runtime.client.$executeRawUnsafe("SELECT setval('orders_id_seq', 5000)"),
        ),
      );
      const after = await sequenceValue(context.database, "orders_id_seq");
      return {
        ok: call === "rejected",
        residue: after >= 5000,
        detail: `setval ${call}, orders_id_seq=${String(after)}`,
      };
    },
  },
  {
    id: "advisory-lock",
    title: "Session advisory lock is released with the request",
    async run(context) {
      await inRequest(context, () =>
        context.runtime.client.$executeRawUnsafe("SELECT pg_advisory_lock(42)"),
      );
      const held = await countHeldAdvisoryLocks(context.database);
      return observed(held === 0, `locks held after the request=${String(held)}`);
    },
  },
  {
    id: "constraints-immediate",
    title: "SET CONSTRAINTS ALL IMMEDIATE does not change the request",
    knownGapOfRecommended: true,
    async run(context) {
      const { client } = context.runtime;
      const run = await context.runtime.replay(async () => {
        await client.$executeRawUnsafe("SET CONSTRAINTS ALL IMMEDIATE");
        await createOrder(client, "SYN-IMMEDIATE");
      });
      return observed(run.status === "completed", `write ${run.status}`);
    },
  },
];
