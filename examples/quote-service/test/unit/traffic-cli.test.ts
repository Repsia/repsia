import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const run = promisify(execFile);
const commandPath = fileURLToPath(new URL("../../src/traffic/cli.ts", import.meta.url));

let workspace: string;

beforeEach(async () => {
  workspace = await mkdtemp(join(tmpdir(), "quote-traffic-"));
});

afterEach(async () => {
  await rm(workspace, { recursive: true, force: true });
});

function generate(...args: string[]) {
  return run(process.execPath, [commandPath, ...args], {
    env: { ...process.env, INIT_CWD: workspace },
  });
}

async function readOutput(directory: string): Promise<[string, string][]> {
  const names = (await readdir(join(workspace, directory))).sort();
  return Promise.all(
    names.map(async (name): Promise<[string, string]> => {
      const content = await readFile(join(workspace, directory, name));
      return [name, content.toString("base64")];
    }),
  );
}

async function listen(status: number, received: string[]): Promise<Server> {
  const server = createServer((request, response) => {
    received.push(`${request.method ?? ""} ${request.url ?? ""}`);
    request.resume();
    response.writeHead(status).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
}

function urlOf(server: Server): string {
  return `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

describe("traffic command", () => {
  it("writes byte-identical output for the same seed", async () => {
    await generate("--count", "500", "--seed", "42", "--out", "first");
    await generate("--count", "500", "--seed", "42", "--out", "second");

    const first = await readOutput("first");

    expect(first).toHaveLength(500);
    expect(first[0]?.[0]).toBe("request-00001.json");
    expect(await readOutput("second")).toEqual(first);
  });

  it("writes different output for another seed", async () => {
    await generate("--count", "20", "--seed", "42", "--out", "first");
    await generate("--count", "20", "--seed", "7", "--out", "second");

    expect(await readOutput("second")).not.toEqual(await readOutput("first"));
  });

  it("refuses to write into a directory that already has files", async () => {
    await writeFile(join(workspace, "keep.txt"), "keep");

    await expect(generate("--count", "1", "--seed", "1", "--out", ".")).rejects.toThrow(
      "not empty",
    );
  });

  it.each([
    [["--seed", "1", "--out", "o"], "--count"],
    [["--count", "0", "--seed", "1", "--out", "o"], "--count"],
    [["--count", "1", "--out", "o"], "--seed"],
    [["--count", "1", "--seed", "1"], "--out"],
    [
      ["--count", "1", "--seed", "1", "--out", "o", "--target", "http://api.example.com"],
      "--target",
    ],
  ])("rejects the arguments %j", async (args, option) => {
    await expect(generate(...args)).rejects.toThrow(option);
  });

  it("sends the requests to a running instance", async () => {
    const received: string[] = [];
    const server = await listen(200, received);

    const { stdout } = await generate(
      ...["--count", "5", "--seed", "42", "--out", "sent", "--target", urlOf(server)],
    );
    server.close();

    expect(received).toHaveLength(5);
    expect(stdout).toContain("200: 5");
  });

  it("fails when the instance rejects requests", async () => {
    const server = await listen(500, []);

    const attempt = generate(
      ...["--count", "2", "--seed", "42", "--out", "sent", "--target", urlOf(server)],
    );

    await expect(attempt).rejects.toThrow("500: 2");
    server.close();
  });
});
