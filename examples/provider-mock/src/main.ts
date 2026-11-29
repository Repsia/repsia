import { readProviderConfiguration } from "./configuration.ts";
import { createProviderServer } from "./server.ts";

const { host, port, seed } = readProviderConfiguration(process.env);
const server = createProviderServer({ seed });

server.listen(port, host, () => {
  console.log(`Provider mock listening on ${host}:${String(port)}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    server.closeAllConnections();
  });
}
