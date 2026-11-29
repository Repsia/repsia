import { readConfiguration } from "./configuration.ts";
import { createApplication } from "./create-application.ts";

const configuration = readConfiguration(process.env);
const application = await createApplication(configuration);

application.enableShutdownHooks();
await application.listen(configuration.port, "127.0.0.1");
