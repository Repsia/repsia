import { Ajv2020 } from "ajv/dist/2020.js";
import standalone from "ajv/dist/standalone/index.js";
import { contractName, jsonValueFileName, type SchemaDocument } from "./schema-documents.ts";

const commonJsRequire = [
  'import { createRequire } from "node:module";',
  "const require = createRequire(import.meta.url);",
].join("\n");

export interface ValidatorSources {
  readonly module: string;
  readonly declarations: string;
}

export function buildValidators(documents: readonly SchemaDocument[]): ValidatorSources {
  const exports = documents.filter(isContract).map(({ fileName, schema }) => ({
    name: validatorName(contractName(fileName)),
    id: String(schema["$id"]),
  }));
  const ajv = new Ajv2020({
    schemas: documents.map(({ schema }) => schema),
    code: { source: true, esm: true },
    inlineRefs: false,
    strict: true,
    strictRequired: false,
    allowUnionTypes: true,
  });
  const references = Object.fromEntries(exports.map(({ name, id }) => [name, id]));
  return {
    module: `${commonJsRequire}\n${withoutSourceLinks(standalone.default(ajv, references))}\n`,
    declarations: declare(exports.map(({ name }) => name)),
  };
}

export function validatorName(contract: string): string {
  const pascalCase = contract
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");
  return `validate${pascalCase}`;
}

function isContract({ fileName, schema }: SchemaDocument): boolean {
  return fileName !== jsonValueFileName && typeof schema["title"] === "string";
}

function withoutSourceLinks(code: string): string {
  return code.replaceAll(/\/\*# sourceURL="[^"]*" \*\//g, "");
}

function declare(names: readonly string[]): string {
  const constants = names.map((name) => `export declare const ${name}: ValidateFunction;\n`);
  return `import type { ValidateFunction } from "ajv";\n\n${constants.join("")}`;
}
