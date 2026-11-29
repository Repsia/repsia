import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { PrismaClient } from "../generated/prisma/client.ts";

@Injectable()
export class DatabaseShutdown implements OnApplicationShutdown {
  constructor(private readonly prisma: PrismaClient) {}

  async onApplicationShutdown(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
