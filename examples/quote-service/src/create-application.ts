import "reflect-metadata";
import type { INestApplication, NestApplicationOptions } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.ts";
import type { Configuration } from "./configuration.ts";
import { UnexpectedErrorFilter } from "./http/unexpected-error.filter.ts";

export async function createApplication(
  configuration: Configuration,
  options: NestApplicationOptions = {},
): Promise<INestApplication> {
  const application = await NestFactory.create(AppModule.register(configuration), options);
  application.useGlobalFilters(new UnexpectedErrorFilter(application.getHttpAdapter()));
  return application;
}
