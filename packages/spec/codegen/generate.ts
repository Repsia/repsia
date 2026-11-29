import { mkdirSync, writeFileSync } from "node:fs";
import { buildGeneratedFiles } from "./generated-files.ts";

for (const { location, content } of await buildGeneratedFiles()) {
  mkdirSync(new URL(".", location), { recursive: true });
  writeFileSync(location, content);
}
