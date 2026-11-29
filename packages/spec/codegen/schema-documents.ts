import { readdirSync, readFileSync } from "node:fs";

export interface SchemaDocument {
  readonly fileName: string;
  readonly schema: SchemaObject;
}

export type SchemaObject = Readonly<Record<string, unknown>>;

export const schemaDirectory = new URL("../schemas/v0/", import.meta.url);
export const jsonValueFileName = "json-value.schema.json";

export function readSchemaDocuments(): SchemaDocument[] {
  return readdirSync(schemaDirectory)
    .filter((fileName) => fileName.endsWith(".schema.json"))
    .sort()
    .map((fileName) => ({ fileName, schema: readSchema(fileName) }));
}

export function contractName(fileName: string): string {
  return fileName.replace(".schema.json", "");
}

function readSchema(fileName: string): SchemaObject {
  return JSON.parse(readFileSync(new URL(fileName, schemaDirectory), "utf8")) as SchemaObject;
}
