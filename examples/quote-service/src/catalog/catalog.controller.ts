import { Controller, Get } from "@nestjs/common";
import { CatalogService } from "./catalog.service.ts";

@Controller("catalog")
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  async list() {
    return { items: await this.catalog.listActiveItems() };
  }
}
