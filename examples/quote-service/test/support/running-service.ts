import type { LoggerService } from "@nestjs/common";
import type { Configuration } from "../../src/configuration.ts";
import { createApplication } from "../../src/create-application.ts";
import { type EventPublisher, eventPublisherToken } from "../../src/events/event-publisher.ts";
import type { InMemoryEventPublisher } from "../../src/events/in-memory-event-publisher.ts";

export async function startService(configuration: Omit<Configuration, "port">) {
  const logLines: string[] = [];
  const application = await createApplication(
    { ...configuration, port: 0 },
    { logger: collectingLogger(logLines) },
  );
  await application.listen(0, "127.0.0.1");
  const events = application.get<EventPublisher>(eventPublisherToken) as InMemoryEventPublisher;
  return {
    url: await application.getUrl(),
    events,
    logLines,
    stop: () => application.close(),
  };
}

function collectingLogger(lines: string[]): LoggerService {
  const collect = (...parts: unknown[]): void => {
    lines.push(JSON.stringify(parts));
  };
  return { log: collect, error: collect, warn: collect };
}
