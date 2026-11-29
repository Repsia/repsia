import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../.tsbuild/prisma-client/client.ts";

export type { PrismaClient, Prisma } from "../../.tsbuild/prisma-client/client.ts";

export function createClientWithAdapter(adapter: PrismaPg): PrismaClient {
  return new PrismaClient({ adapter });
}

export function createUnmanagedClient(connectionString: string): PrismaClient {
  return createClientWithAdapter(new PrismaPg({ connectionString }));
}
