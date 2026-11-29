import { createServer, type Server } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import type { ReplayRun, ReplayRuntime } from "../approaches/replay-runtime.ts";
import { confirmOrder, createOrder } from "./write-paths.ts";

export interface DisconnectProbe {
  readonly server: Server;
  readonly run: Promise<ReplayRun<void>>;
  readonly lateWrite: Promise<string>;
}

export function createSlowOrderService(runtime: ReplayRuntime): DisconnectProbe {
  const run = Promise.withResolvers<ReplayRun<void>>();
  const lateWrite = Promise.withResolvers<string>();
  const server = createServer((_request, response) => {
    const disconnected = new AbortController();
    response.on("close", () => disconnected.abort());
    const handle = async () => {
      await createOrder(runtime.client, "SYN-DISCONNECT");
      response.write("first write done\n");
      await delay(400);
      await confirmOrder(runtime.client, "SYN-DISCONNECT").then(
        () => lateWrite.resolve("accepted"),
        () => lateWrite.resolve("rejected"),
      );
      response.end();
    };
    void runtime.replay(handle, { signal: disconnected.signal }).then(run.resolve, run.reject);
  });
  return { server, run: run.promise, lateWrite: lateWrite.promise };
}
