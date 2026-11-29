import { readFile } from "node:fs/promises";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { queryOutsideReplay } from "./admin.ts";

const postgresImage =
  "postgres:17.11@sha256:2d2b8998d31037bf721cfdf764d76ba74171b4fab3431b7f72c27c56ddbdf9e3";
const cleanupImage =
  "testcontainers/ryuk@sha256:7c1a8a9a47c780ed0f983770a662f80deb115d95cce3e2daa3d12115b8cd28f0";
const applicationRole = "repsia_app";
const applicationPassword = "synthetic-app-password";

export type DatabaseFlavor = "plain" | "guarded";

export interface ScenarioDatabase {
  readonly name: string;
  readonly applicationUrl: string;
  readonly adminUrl: string;
}

export interface PostgresServer {
  createDatabase(flavor: DatabaseFlavor): Promise<ScenarioDatabase>;
  stop(): Promise<void>;
}

const grantFiles: Record<DatabaseFlavor, string> = {
  plain: "plain-grants.sql",
  guarded: "commit-guard.sql",
};

export async function startPostgresServer(): Promise<PostgresServer> {
  process.env["RYUK_CONTAINER_IMAGE"] = cleanupImage;
  const container = await new PostgreSqlContainer(postgresImage).start();
  const rootUrl = container.getConnectionUri();
  await queryOutsideReplay(
    rootUrl,
    `CREATE ROLE ${applicationRole} LOGIN PASSWORD '${applicationPassword}'`,
  );
  await createTemplate(rootUrl, "plain");
  await createTemplate(rootUrl, "guarded");
  let databaseCount = 0;
  return {
    async createDatabase(flavor) {
      databaseCount += 1;
      const name = `scenario_${String(databaseCount)}`;
      await queryOutsideReplay(rootUrl, `CREATE DATABASE ${name} TEMPLATE template_${flavor}`);
      return {
        name,
        adminUrl: withDatabase(rootUrl, name),
        applicationUrl: asApplication(withDatabase(rootUrl, name)),
      };
    },
    async stop() {
      await container.stop();
    },
  };
}

async function createTemplate(rootUrl: string, flavor: DatabaseFlavor): Promise<void> {
  const name = `template_${flavor}`;
  await queryOutsideReplay(rootUrl, `CREATE DATABASE ${name}`);
  const templateUrl = withDatabase(rootUrl, name);
  await queryOutsideReplay(templateUrl, await readSql("schema.sql"));
  await queryOutsideReplay(templateUrl, await readSql(grantFiles[flavor]));
}

function readSql(fileName: string): Promise<string> {
  return readFile(new URL(`../../prisma/${fileName}`, import.meta.url), "utf8");
}

function withDatabase(connectionString: string, database: string): string {
  const url = new URL(connectionString);
  url.pathname = `/${database}`;
  return url.toString();
}

function asApplication(connectionString: string): string {
  const url = new URL(connectionString);
  url.username = applicationRole;
  url.password = applicationPassword;
  return url.toString();
}
