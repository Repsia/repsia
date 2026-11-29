import { type ChildProcess, spawn } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it, vi } from "vitest";
import { listenOnLoopback } from "../support/listen.ts";

const entryPoint = fileURLToPath(new URL("../../dist/main.js", import.meta.url));
let service: ChildProcess | undefined;

afterAll(() => {
  service?.kill();
});

async function reserveFreePort(): Promise<string> {
  const placeholder = await listenOnLoopback(createServer());
  await placeholder.close();
  return new URL(placeholder.url).port;
}

describe("the built service", () => {
  it("boots with source maps and serves the catalog", async () => {
    const port = await reserveFreePort();
    service = spawn(process.execPath, ["--enable-source-maps", entryPoint], {
      env: { ...process.env, PORT: port },
      stdio: "ignore",
    });

    const status = await vi.waitFor(
      async () => (await fetch(`http://127.0.0.1:${port}/catalog`)).status,
      { timeout: 15_000, interval: 100 },
    );

    expect(status).toBe(200);
  });
});
