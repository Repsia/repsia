import { readFile } from "node:fs/promises";

const composeFile = new URL("../../compose.yaml", import.meta.url);

export async function readPostgresImage(): Promise<string> {
  const [, image] = /image: (postgres:\S+)/.exec(await readFile(composeFile, "utf8")) ?? [];
  if (image === undefined) {
    throw new Error("compose.yaml does not name a Postgres image");
  }
  return image;
}
