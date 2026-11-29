import { Injectable } from "@nestjs/common";
import { PrismaClient } from "../generated/prisma/client.ts";

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaClient) {}

  async listActiveItems() {
    const items = await this.prisma.catalogItem.findMany({
      where: { active: true },
      orderBy: { sku: "asc" },
    });
    return items.map((item) => ({
      sku: item.sku,
      name: item.name,
      unitPrice: item.unitPrice.toFixed(2),
      weightGrams: item.weightGrams,
    }));
  }
}
