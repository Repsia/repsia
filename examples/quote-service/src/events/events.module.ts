import { Global, Module } from "@nestjs/common";
import { eventPublisherToken } from "./event-publisher.ts";
import { InMemoryEventPublisher } from "./in-memory-event-publisher.ts";

@Global()
@Module({
  providers: [{ provide: eventPublisherToken, useClass: InMemoryEventPublisher }],
  exports: [eventPublisherToken],
})
export class EventsModule {}
