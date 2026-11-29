import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { TrafficRequest } from "./traffic-requests.ts";

export async function writeRequests(
  directory: string,
  requests: readonly TrafficRequest[],
): Promise<void> {
  await mkdir(directory, { recursive: true });
  if ((await readdir(directory)).length > 0) {
    throw new Error("The output directory is not empty");
  }
  for (const [index, request] of requests.entries()) {
    const name = `request-${String(index + 1).padStart(5, "0")}.json`;
    await writeFile(join(directory, name), `${JSON.stringify(request, null, 2)}\n`);
  }
}
