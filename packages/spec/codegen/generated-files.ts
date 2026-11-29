import { buildTypes } from "./build-types.ts";
import { buildValidators } from "./build-validators.ts";
import { readSchemaDocuments } from "./schema-documents.ts";

export interface GeneratedFile {
  readonly location: URL;
  readonly content: string;
}

export async function buildGeneratedFiles(): Promise<GeneratedFile[]> {
  const documents = readSchemaDocuments();
  const validators = buildValidators(documents);
  return [
    generatedFile("../src/types/contracts.ts", await buildTypes(documents)),
    generatedFile("../generated/validators.js", validators.module),
    generatedFile("../generated/validators.d.ts", validators.declarations),
  ];
}

function generatedFile(path: string, content: string): GeneratedFile {
  return { location: new URL(path, import.meta.url), content };
}
