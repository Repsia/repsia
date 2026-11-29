import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";
import { assertCommitGuard } from "../approaches/commit-guard.ts";
import { PinnedScope } from "../approaches/pinned-scope.ts";
import { defaultLimits } from "../approaches/replay-runtime.ts";
import { queryOutsideReplay } from "../database/admin.ts";
import { createUnmanagedClient } from "../service/client.ts";
import { customerExists } from "../service/outcome-reader.ts";
import {
  attempt,
  inRequest,
  observed,
  refusedInRequest,
  shortReason,
  type Scenario,
  type ScenarioContext,
} from "./scenario.ts";

const insertCustomer = "INSERT INTO customers (name) VALUES ('synthetic-escape')";

function asInvisibleDriver(context: ScenarioContext, statement: string) {
  return queryOutsideReplay(context.database.applicationUrl, statement);
}

async function withOwnClient<Value>(
  context: ScenarioContext,
  work: (client: pg.Client) => Promise<Value>,
): Promise<Value> {
  const client = new pg.Client({ connectionString: context.database.applicationUrl });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

async function expectStartupRefusal(connectionString: string, expectedReason: string) {
  try {
    await assertCommitGuard(connectionString);
    return observed(false, "the startup check accepted the database");
  } catch (error) {
    const reason = shortReason(error);
    return observed(reason.startsWith("replay refuses") && reason.includes(expectedReason), reason);
  }
}

export const escapeScenarios: readonly Scenario[] = [
  {
    id: "no-scope",
    title: "Query with no replay scope is refused",
    async run({ runtime }) {
      const write = await attempt(() =>
        runtime.client.customer.create({ data: { name: "synthetic-no-scope" } }),
      );
      return observed(write === "rejected", `write ${write}`);
    },
  },
  {
    id: "floating-write",
    title: "Floating write after the scope closed is refused",
    async run(context) {
      const late = Promise.withResolvers<string>();
      await inRequest(context, () => {
        setTimeout(() => {
          void attempt(() =>
            context.runtime.client.customer.create({ data: { name: "synthetic-floating" } }),
          ).then(late.resolve);
        }, 150);
        return Promise.resolve();
      });
      const write = await late.promise;
      await delay(50);
      return observed(write === "rejected", `late write ${write}`);
    },
  },
  {
    id: "second-client-integrated",
    title: "Second PrismaClient created through the SDK joins the same transaction",
    async run(context) {
      const second = context.runtime.createIntegratedClient();
      const visible = await inRequest(context, async () => {
        await second.customer.create({ data: { name: "synthetic-second" } });
        return customerExists(context.runtime.client, "synthetic-second");
      });
      return observed(visible, `visible to the first client=${String(visible)}`);
    },
  },
  {
    id: "second-client-unmanaged",
    title: "Second PrismaClient with its own adapter cannot write",
    run(context) {
      const second = context.disconnectAfterwards(
        createUnmanagedClient(context.database.applicationUrl),
      );
      return refusedInRequest(context, () =>
        second.customer.create({ data: { name: "synthetic-unmanaged" } }),
      );
    },
  },
  {
    id: "raw-pg-client",
    title: "App's own pg.Client cannot write",
    run: (context) =>
      refusedInRequest(context, () =>
        withOwnClient(context, (client) => client.query(insertCustomer)),
      ),
  },
  {
    id: "swallowed-bypass",
    title: "A bypass attempt fails the request even when the app catches it",
    async run(context) {
      const run = await context.runtime.replay(() =>
        attempt(() => withOwnClient(context, (client) => client.query("SELECT 1"))),
      );
      return observed(run.status === "failed", `request ${run.status}`);
    },
  },
  {
    id: "invisible-driver",
    title: "Write from a driver the JavaScript layer cannot see is refused",
    run: (context) => refusedInRequest(context, () => asInvisibleDriver(context, insertCustomer)),
  },
  {
    id: "invisible-truncate",
    title: "TRUNCATE from a driver the JavaScript layer cannot see is refused",
    run: (context) =>
      refusedInRequest(context, () => asInvisibleDriver(context, "TRUNCATE audit_entries")),
  },
  {
    id: "invisible-large-object",
    title: "Large object from a driver the JavaScript layer cannot see is refused",
    run: (context) =>
      refusedInRequest(context, () => asInvisibleDriver(context, "SELECT lo_create(0)")),
  },
  {
    id: "invisible-owner-truncate",
    title: "TRUNCATE with an owner credential from an invisible driver is refused",
    knownResidualWrite: true,
    run: (context) =>
      refusedInRequest(context, () =>
        queryOutsideReplay(context.database.adminUrl, "TRUNCATE audit_entries"),
      ),
  },
  {
    id: "escape-detector",
    title: "A COMMIT that reaches the pinned connection is detected at close",
    onlyFor: ["B"],
    async run({ database }) {
      const pool = new pg.Pool({ connectionString: database.applicationUrl });
      try {
        const connection = await pool.connect();
        const scope = await PinnedScope.open(connection, "synthetic-scope", defaultLimits);
        await connection.query("COMMIT");
        const report = await scope.close();
        return observed(report.escaped, `escaped=${String(report.escaped)}`);
      } finally {
        await pool.end();
      }
    },
  },
  {
    id: "startup-owner",
    title: "Startup check refuses an owner or superuser role",
    onlyFor: ["C"],
    run: ({ database }) => expectStartupRefusal(database.adminUrl, "superuser"),
  },
  {
    id: "startup-unguarded-table",
    title: "Startup check refuses a table without the commit guard",
    onlyFor: ["C"],
    async run({ database }) {
      await queryOutsideReplay(database.adminUrl, "CREATE TABLE synthetic_late_table (id int)");
      return expectStartupRefusal(database.applicationUrl, "synthetic_late_table");
    },
  },
  {
    id: "startup-other-schema",
    title: "Startup check covers tables outside the public schema",
    onlyFor: ["C"],
    async run({ database }) {
      await queryOutsideReplay(database.adminUrl, "CREATE SCHEMA synthetic_schema");
      await queryOutsideReplay(database.adminUrl, "CREATE TABLE synthetic_schema.hidden (id int)");
      return expectStartupRefusal(database.applicationUrl, "synthetic_schema.hidden");
    },
  },
];
