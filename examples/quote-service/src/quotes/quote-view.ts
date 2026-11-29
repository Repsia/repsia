import type { Prisma } from "../generated/prisma/client.ts";
import type { StoredQuote } from "./quote.repository.ts";

export type QuoteView = ReturnType<typeof toQuoteView>;

export function toQuoteView(quote: StoredQuote) {
  return {
    id: quote.id,
    createdAt: quote.createdAt.toISOString(),
    customer: {
      name: quote.customerName,
      email: quote.customerEmail,
      phone: quote.customerPhone,
    },
    payment: { cardLastFour: quote.cardLastFour },
    destination: {
      countryCode: quote.destinationCountry,
      postalCode: quote.destinationPostalCode,
    },
    currency: quote.currency,
    subtotal: formatMoney(quote.subtotal),
    discountTotal: formatMoney(quote.discountTotal),
    feeTotal: formatMoney(quote.feeTotal),
    shippingTotal: formatMoney(quote.shippingTotal),
    insuranceTotal: formatMoney(quote.insuranceTotal),
    taxTotal: formatMoney(quote.taxTotal),
    total: formatMoney(quote.total),
    items: quote.items.map((item) => ({
      sku: item.sku,
      quantity: item.quantity,
      unitPrice: formatMoney(item.unitPrice),
      discount: formatMoney(item.discount),
      lineTotal: formatMoney(item.lineTotal),
    })),
    fees: quote.fees.map((fee) => ({
      code: fee.code,
      description: fee.description,
      amount: formatMoney(fee.amount),
    })),
    rates: quote.rates.map((rate) => ({
      kind: rate.kind,
      serviceLevel: rate.serviceLevel,
      amount: formatMoney(rate.amount),
      estimatedDays: rate.estimatedDays,
      selected: rate.selected,
    })),
  };
}

function formatMoney(amount: Prisma.Decimal): string {
  return amount.toFixed(2);
}
