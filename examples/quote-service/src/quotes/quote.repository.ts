import { Injectable } from "@nestjs/common";
import { type Prisma, PrismaClient } from "../generated/prisma/client.ts";
import type { PricedQuote } from "./pricing.ts";
import type { QuoteRequest } from "./quote-request.ts";

export const quoteRelations = {
  items: { orderBy: { position: "asc" } },
  fees: { orderBy: { code: "asc" } },
  rates: { orderBy: [{ kind: "asc" }, { serviceLevel: "asc" }] },
} satisfies Prisma.QuoteInclude;

export type StoredQuote = Prisma.QuoteGetPayload<{ include: typeof quoteRelations }>;

@Injectable()
export class QuoteRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(request: QuoteRequest, priced: PricedQuote): Promise<StoredQuote> {
    const quoteId = await this.prisma.$transaction(async (transaction) => {
      const { id } = await transaction.quote.create({ data: toQuoteRow(request, priced) });
      await transaction.quoteItem.createMany({
        data: priced.lines.map((line) => ({ ...line, quoteId: id })),
      });
      await transaction.quoteFee.createMany({
        data: priced.fees.map((fee) => ({ ...fee, quoteId: id })),
      });
      await transaction.quoteRate.createMany({
        data: priced.rates.map((rate) => ({ ...rate, quoteId: id })),
      });
      return id;
    });
    return this.prisma.quote.findUniqueOrThrow({
      where: { id: quoteId },
      include: quoteRelations,
    });
  }

  find(id: string): Promise<StoredQuote | null> {
    return this.prisma.quote.findUnique({ where: { id }, include: quoteRelations });
  }
}

function toQuoteRow(request: QuoteRequest, priced: PricedQuote) {
  return {
    customerName: request.customer.name,
    customerEmail: request.customer.email,
    customerPhone: request.customer.phone,
    cardLastFour: request.payment.cardNumber.slice(-4),
    destinationCountry: request.destination.countryCode,
    destinationPostalCode: request.destination.postalCode,
    currency: priced.currency,
    subtotal: priced.subtotal,
    discountTotal: priced.discountTotal,
    feeTotal: priced.feeTotal,
    shippingTotal: priced.shippingTotal,
    insuranceTotal: priced.insuranceTotal,
    taxTotal: priced.taxTotal,
    total: priced.total,
  };
}
