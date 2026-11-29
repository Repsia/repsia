import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { createPrismaClient } from "../../src/database/create-prisma-client.ts";
import { seedDatabase } from "../../src/seed/seed-database.ts";
import { readPostgresImage } from "./postgres-image.ts";

const run = promisify(execFile);
const projectDirectory = fileURLToPath(new URL("../..", import.meta.url));

export async function startDisposableDatabase() {
  const container = await new PostgreSqlContainer(await readPostgresImage()).start();
  const databaseUrl = container.getConnectionUri();
  await run("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    cwd: projectDirectory,
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
  const prisma = createPrismaClient(databaseUrl);
  await seedDatabase(prisma);
  return {
    url: databaseUrl,
    prisma,
    stop: async () => {
      await prisma.$disconnect();
      await container.stop();
    },
  };
}
