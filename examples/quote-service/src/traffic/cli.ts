import { parseTrafficArguments } from "./arguments.ts";
import { sendRequests } from "./send-requests.ts";
import { createTrafficRequests } from "./traffic-requests.ts";
import { writeRequests } from "./write-requests.ts";

async function generateTraffic(args: string[]): Promise<void> {
  const baseDirectory = process.env["INIT_CWD"] ?? process.cwd();
  const options = parseTrafficArguments(args, baseDirectory);
  const requests = createTrafficRequests(options);
  await writeRequests(options.outputDirectory, requests);
  console.log(`Wrote ${String(requests.length)} request(s) to ${options.outputDirectory}`);
  if (options.target !== undefined) {
    report(await sendRequests(options.target, requests));
  }
}

function report(countsByStatus: Map<number, number>): void {
  const summary = [...countsByStatus]
    .map(([status, count]) => `${String(status)}: ${String(count)}`)
    .join(", ");
  if ([...countsByStatus.keys()].some((status) => status >= 300)) {
    throw new Error(`Some requests failed. Responses by status: ${summary}`);
  }
  console.log(`Responses by status: ${summary}`);
}

try {
  await generateTraffic(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
