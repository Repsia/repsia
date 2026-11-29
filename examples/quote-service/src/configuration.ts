import { z } from "zod";
import { localDatabaseUrl } from "./database/local-database-url.ts";

export interface Configuration {
  readonly databaseUrl: string;
  readonly providerBaseUrl: string;
  readonly port: number;
}

export const configurationToken = Symbol("Configuration");

const environmentSchema = z.object({
  DATABASE_URL: z.string().min(1).default(localDatabaseUrl),
  PROVIDER_BASE_URL: z.url({ protocol: /^https?$/ }).default("http://127.0.0.1:4010"),
  PORT: z
    .string()
    .regex(/^\d{1,5}$/)
    .default("3000")
    .transform(Number)
    .pipe(z.number().max(65_535)),
});

export function readConfiguration(environment: NodeJS.ProcessEnv): Configuration {
  const variables = environmentSchema.parse(environment);
  return {
    databaseUrl: variables.DATABASE_URL,
    providerBaseUrl: variables.PROVIDER_BASE_URL,
    port: variables.PORT,
  };
}
