import { Injectable } from "@nestjs/common";
import type { EventPublisher, QuoteCreatedEvent } from "./event-publisher.ts";

const retainedEventLimit = 1000;

@Injectable()
export class InMemoryEventPublisher implements EventPublisher {
  private readonly events: QuoteCreatedEvent[] = [];

  publish(event: QuoteCreatedEvent): Promise<void> {
    this.events.push(event);
    if (this.events.length > retainedEventLimit) {
      this.events.shift();
    }
    return Promise.resolve();
  }

  publishedEvents(): readonly QuoteCreatedEvent[] {
    return [...this.events];
  }
}
