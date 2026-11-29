import { type DynamicModule, Module } from "@nestjs/common";
import { CatalogModule } from "./catalog/catalog.module.ts";
import { ConfigurationModule } from "./configuration.module.ts";
import type { Configuration } from "./configuration.ts";
import { DatabaseModule } from "./database/database.module.ts";
import { EventsModule } from "./events/events.module.ts";
import { QuotesModule } from "./quotes/quotes.module.ts";

@Module({})
export class AppModule {
  static register(configuration: Configuration): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigurationModule.register(configuration),
        DatabaseModule,
        EventsModule,
        CatalogModule,
        QuotesModule,
      ],
    };
  }
}
