import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { isLoopbackHostname } from "../network/loopback.ts";

const maximumCount = 99_999;

export interface TrafficArguments {
  readonly seed: string;
  readonly count: number;
  readonly outputDirectory: string;
  readonly target: URL | undefined;
}

export function parseTrafficArguments(args: string[], baseDirectory: string): TrafficArguments {
  const { values } = parseArgs({
    args,
    options: {
      count: { type: "string" },
      seed: { type: "string" },
      out: { type: "string" },
      target: { type: "string" },
    },
  });
  return {
    count: parseCount(requireValue(values.count, "--count")),
    seed: requireValue(values.seed, "--seed"),
    outputDirectory: resolve(baseDirectory, requireValue(values.out, "--out")),
    target: values.target === undefined ? undefined : parseTarget(values.target),
  };
}

function requireValue(value: string | undefined, option: string): string {
  if (value === undefined || value === "") {
    throw new Error(`${option} is required`);
  }
  return value;
}

function parseCount(value: string): number {
  const count = Number(value);
  if (!/^\d+$/.test(value) || count < 1 || count > maximumCount) {
    throw new Error(`--count must be a whole number between 1 and ${String(maximumCount)}`);
  }
  return count;
}

function parseTarget(value: string): URL {
  const target = URL.parse(value);
  if (target?.protocol !== "http:" || !isLoopbackHostname(target.hostname)) {
    throw new Error("--target must be an http URL of an instance on this machine");
  }
  return target;
}
