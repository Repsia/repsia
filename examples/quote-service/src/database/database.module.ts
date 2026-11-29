import { Global, Module } from "@nestjs/common";
import { type Configuration, configurationToken } from "../configuration.ts";
import { PrismaClient } from "../generated/prisma/client.ts";
import { createPrismaClient } from "./create-prisma-client.ts";
import { DatabaseShutdown } from "./database-shutdown.ts";

@Global()
@Module({
  providers: [
    {
      provide: PrismaClient,
      inject: [configurationToken],
      useFactory: (configuration: Configuration) => createPrismaClient(configuration.databaseUrl),
    },
    DatabaseShutdown,
  ],
  exports: [PrismaClient],
})
export class DatabaseModule {}
