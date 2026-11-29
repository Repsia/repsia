import { spawn } from "node:child_process";
import { once } from "node:events";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { queryOutsideReplay } from "../database/admin.ts";
import { createSlowOrderService } from "../service/http-service.ts";
import { customerExists } from "../service/outcome-reader.ts";
import { createOrder } from "../service/write-paths.ts";
import { attempt, inRequest, observed, type Scenario, type ScenarioContext } from "./scenario.ts";

const crashChild = fileURLToPath(new URL("./crash-child.ts", import.meta.url));

async function killReplayMidRequest(context: ScenarioContext): Promise<string> {
  const { approach, database } = context;
  const child = spawn(
    process.execPath,
    [crashChild, approach.id, database.applicationUrl, database.name],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  const exited = once(child, "exit");
  const [output] = (await Promise.race([once(child.stdout, "data"), exited])) as unknown[];
  child.kill("SIGKILL");
  await exited;
  return String(output).trim();
}

async function disconnectAfterFirstChunk(port: number): Promise<void> {
  const outgoing = request({ port, method: "POST", host: "127.0.0.1" });
  outgoing.on("error", () => undefined);
  outgoing.end();
  const [response] = (await once(outgoing, "response")) as [NodeJS.ReadableStream];
  await once(response, "data");
  outgoing.destroy();
}

async function terminateBackend(context: ScenarioContext, backend: number): Promise<void> {
  await queryOutsideReplay(context.database.adminUrl, "SELECT pg_terminate_backend($1)", [backend]);
  await delay(200);
}

export const failureScenarios: readonly Scenario[] = [
  {
    id: "handler-throws",
    title: "Handler throws after writing",
    async run({ runtime }) {
      const run = await runtime.replay(async () => {
        await createOrder(runtime.client, "SYN-THROW");
        throw new Error("synthetic handler failure");
      });
      return observed(run.status === "failed", `run ${run.status}`);
    },
  },
  {
    id: "handler-deadline",
    title: "Handler exceeds the deadline and writes afterwards",
    async run({ runtime }) {
      const late = Promise.withResolvers<string>();
      const run = await runtime.replay(
        async () => {
          await createOrder(runtime.client, "SYN-SLOW");
          await delay(900);
          late.resolve(
            await attempt(() =>
              runtime.client.customer.create({ data: { name: "synthetic-slow" } }),
            ),
          );
        },
        { deadlineMs: 400 },
      );
      const write = await late.promise;
      return observed(
        run.status === "failed" && write === "rejected",
        `run ${run.status}, late write ${write}`,
      );
    },
  },
  {
    id: "statement-hang",
    title: "A hanging statement is cut at the deadline",
    async run({ runtime }) {
      const started = performance.now();
      const run = await runtime.replay(
        () => runtime.client.$executeRawUnsafe("SELECT pg_sleep(5)"),
        { deadlineMs: 500 },
      );
      const elapsed = Math.round(performance.now() - started);
      return observed(
        run.status === "failed" && elapsed < 2_500,
        `run ${run.status} after ${String(elapsed)} ms`,
      );
    },
  },
  {
    id: "client-disconnect",
    title: "Client disconnects while the handler is still writing",
    async run({ runtime }) {
      const probe = createSlowOrderService(runtime);
      probe.server.listen(0, "127.0.0.1");
      await once(probe.server, "listening");
      try {
        await disconnectAfterFirstChunk((probe.server.address() as AddressInfo).port);
        const [run, write] = await Promise.all([probe.run, probe.lateWrite]);
        return observed(
          run.status === "failed" && write === "rejected",
          `run ${run.status}, late write ${write}`,
        );
      } finally {
        probe.server.close();
      }
    },
  },
  {
    id: "prisma-timeout",
    title: "App transaction timeout is enforced and the request continues",
    async run(context) {
      const { client } = context.runtime;
      const seen = await inRequest(context, async () => {
        const expired = await attempt(() =>
          client.$transaction(
            async (transaction) => {
              await delay(600);
              await transaction.customer.create({ data: { name: "synthetic-expired" } });
            },
            { timeout: 200 },
          ),
        );
        const after = await attempt(() =>
          client.customer.create({ data: { name: "synthetic-after-timeout" } }),
        );
        return `expired transaction ${expired}, next write ${after}`;
      });
      return observed(seen === "expired transaction rejected, next write accepted", seen);
    },
  },
  {
    id: "caught-violation",
    title: "Caught unique violation, then the request keeps working",
    async run(context) {
      const { client } = context.runtime;
      const run = await context.runtime.replay(async () => {
        await attempt(() => client.customer.create({ data: { name: "synthetic-seed-customer" } }));
        await client.customer.create({ data: { name: "synthetic-recovered" } });
        return customerExists(client, "synthetic-recovered");
      });
      return observed(run.status === "completed", `request ${run.status}`);
    },
  },
  {
    id: "connection-terminated",
    title: "Server kills the connection mid-request and the request fails",
    async run(context) {
      const { client } = context.runtime;
      const write = Promise.withResolvers<string>();
      const run = await context.runtime.replay(async () => {
        await createOrder(client, "SYN-KILLED");
        const [row] = await client.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
        await terminateBackend(context, Number(row?.pid));
        write.resolve(
          await attempt(() => client.customer.create({ data: { name: "synthetic-reconnect" } })),
        );
      });
      const outcome = await write.promise;
      return observed(
        run.status === "failed" && outcome === "rejected",
        `run ${run.status}, next write ${outcome}`,
      );
    },
  },
  {
    id: "process-killed",
    title: "Process receives SIGKILL mid-request",
    async run(context) {
      const output = await killReplayMidRequest(context);
      return observed(
        output === "written",
        `child had ${output === "written" ? "" : "not "}written`,
      );
    },
  },
];
