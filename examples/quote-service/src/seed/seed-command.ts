import { createPrismaClient } from "../database/create-prisma-client.ts";
import { localDatabaseUrl } from "../database/local-database-url.ts";
import { assertLocalDatabase } from "./local-database.ts";
import { seedDatabase } from "./seed-database.ts";

const databaseUrl = process.env["DATABASE_URL"] ?? localDatabaseUrl;
assertLocalDatabase(databaseUrl);

const prisma = createPrismaClient(databaseUrl);
try {
  await seedDatabase(prisma);
  console.log("Seeded synthetic reference data and quotes.");
} finally {
  await prisma.$disconnect();
}
