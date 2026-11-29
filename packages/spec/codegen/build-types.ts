import { compile, type JSONSchema } from "json-schema-to-typescript";
import { jsonValueFileName, type SchemaDocument, type SchemaObject } from "./schema-documents.ts";

const jsonValueTypes = `export type JsonValue = null | boolean | number | string | JsonValue[] | JsonObject;

export interface JsonObject {
  [key: string]: JsonValue;
}
`;

export async function buildTypes(documents: readonly SchemaDocument[]): Promise<string> {
  const contracts = documents.filter(({ fileName }) => fileName !== jsonValueFileName);
  const titles = new Map(contracts.map(({ fileName, schema }) => [fileName, schema["title"]]));
  const definitions = Object.fromEntries(
    contracts.flatMap(({ schema }) => namedDefinitions(schema, titles)),
  );
  const declarations = await compile(bundle(definitions), "ContractBundle", {
    bannerComment: "",
    ignoreMinAndMaxItems: true,
    unreachableDefinitions: true,
    style: { printWidth: 100 },
  });
  return `${jsonValueTypes}\n${withoutBundleArtifacts(declarations)}`;
}

function withoutBundleArtifacts(declarations: string): string {
  return declarations
    .replaceAll(/\/\*\*[\s\S]*?\*\/\n/g, "")
    .replace("export interface ContractBundle {}\n", "");
}

function bundle(definitions: Record<string, unknown>): JSONSchema {
  return { type: "object", additionalProperties: false, $defs: definitions };
}

function namedDefinitions(
  schema: SchemaObject,
  titles: ReadonlyMap<string, unknown>,
): [string, unknown][] {
  const root = withoutKeywords(schema, ["$defs", "$schema", "$id"]);
  const shared = Object.entries(schema["$defs"] ?? {});
  const own: [string, unknown][] = typeof root["title"] === "string" ? [[root["title"], root]] : [];
  return [...own, ...shared].map(([name, definition]) => [
    name,
    { ...(toTypeSchema(definition, titles) as SchemaObject), title: name },
  ]);
}

function withoutKeywords(schema: SchemaObject, keywords: readonly string[]): SchemaObject {
  return Object.fromEntries(Object.entries(schema).filter(([key]) => !keywords.includes(key)));
}

function toTypeSchema(node: unknown, titles: ReadonlyMap<string, unknown>): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => toTypeSchema(item, titles));
  }
  if (typeof node !== "object" || node === null) {
    return node;
  }
  const reference = (node as SchemaObject)["$ref"];
  if (typeof reference === "string") {
    return toTypeReference(reference, titles);
  }
  return Object.fromEntries(
    Object.entries(node)
      .filter(([keyword, value]) => !(keyword === "anyOf" && onlyRequiresProperties(value)))
      .map(([keyword, value]) => [keyword, toTypeSchema(value, titles)]),
  );
}

function toTypeReference(reference: string, titles: ReadonlyMap<string, unknown>): SchemaObject {
  const [fileName = "", pointer = ""] = reference.split("#");
  if (fileName === jsonValueFileName) {
    return { tsType: pointer === "" ? "JsonValue" : "JsonObject" };
  }
  const name = pointer === "" ? String(titles.get(fileName)) : pointer.replace("/$defs/", "");
  return { $ref: `#/$defs/${name}` };
}

function onlyRequiresProperties(alternatives: unknown): boolean {
  return (
    Array.isArray(alternatives) &&
    alternatives.every((alternative) => Object.hasOwn(alternative as SchemaObject, "required")) &&
    alternatives.every((alternative) => !Object.hasOwn(alternative as SchemaObject, "properties"))
  );
}
