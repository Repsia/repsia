export interface QuoteCreatedEvent {
  readonly type: "quote.created";
  readonly quoteId: string;
  readonly currency: string;
  readonly total: string;
}

export interface EventPublisher {
  publish(event: QuoteCreatedEvent): Promise<void>;
}

export const eventPublisherToken = Symbol("EventPublisher");
