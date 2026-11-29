import { approaches } from "../approaches/all-approaches.ts";
import { createOrder } from "../service/write-paths.ts";

const [approachId, applicationUrl, name] = process.argv.slice(2);
const approach = approaches.find((candidate) => candidate.id === approachId);
if (approach === undefined || applicationUrl === undefined || name === undefined) {
  throw new Error("usage: crash-child <approach> <application-url> <database>");
}
const runtime = await approach.open({ name, applicationUrl, adminUrl: "" }, 2);
await runtime.replay(async () => {
  await createOrder(runtime.client, "SYN-CRASH");
  process.stdout.write("written\n");
  await new Promise((resolve) => setTimeout(resolve, 60_000));
});
