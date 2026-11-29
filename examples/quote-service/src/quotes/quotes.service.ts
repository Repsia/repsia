import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { type EventPublisher, eventPublisherToken } from "../events/event-publisher.ts";
import { InsuranceClient } from "../provider/insurance-client.ts";
import { ShippingRateClient } from "../provider/shipping-rate-client.ts";
import { PricingReferenceService } from "./pricing-reference.service.ts";
import { priceLines, type PricedLines, priceQuote } from "./pricing.ts";
import type { QuoteRequest } from "./quote-request.ts";
import { type QuoteView, toQuoteView } from "./quote-view.ts";
import { QuoteRepository } from "./quote.repository.ts";

@Injectable()
export class QuotesService {
  constructor(
    private readonly reference: PricingReferenceService,
    private readonly shipping: ShippingRateClient,
    private readonly insurance: InsuranceClient,
    private readonly quotes: QuoteRepository,
    @Inject(eventPublisherToken) private readonly events: EventPublisher,
  ) {}

  async create(request: QuoteRequest): Promise<QuoteView> {
    const [rules, settings, requestedLines] = await Promise.all([
      this.reference.readRules(),
      this.reference.readSettings(),
      this.reference.readRequestedLines(request.items),
    ]);
    const lines = priceLines(requestedLines, rules);
    const rates = await this.fetchRates(request, lines, settings.currency);
    const { countryCode } = request.destination;
    const priced = priceQuote({ lines, rules, settings, countryCode, rates });
    const quote = toQuoteView(await this.quotes.create(request, priced));
    await this.events.publish({
      type: "quote.created",
      quoteId: quote.id,
      currency: quote.currency,
      total: quote.total,
    });
    return quote;
  }

  async get(id: string): Promise<QuoteView> {
    const quote = await this.quotes.find(id);
    if (quote === null) {
      throw new NotFoundException("quote not found");
    }
    return toQuoteView(quote);
  }

  private async fetchRates(request: QuoteRequest, lines: PricedLines, currency: string) {
    const shipping = await this.shipping.fetchRates(
      {
        destination: request.destination,
        recipient: { name: request.customer.name },
        totalWeightGrams: lines.totalWeightGrams,
      },
      currency,
    );
    const insurance = await this.insurance.fetchRate({
      declaredValue: lines.merchandiseTotal.toFixed(2),
      currency,
      contact: { email: request.customer.email },
    });
    return { shipping, insurance };
  }
}
