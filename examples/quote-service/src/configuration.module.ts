import { type DynamicModule, Module } from "@nestjs/common";
import { type Configuration, configurationToken } from "./configuration.ts";

@Module({})
export class ConfigurationModule {
  static register(configuration: Configuration): DynamicModule {
    return {
      module: ConfigurationModule,
      global: true,
      providers: [{ provide: configurationToken, useValue: configuration }],
      exports: [configurationToken],
    };
  }
}
