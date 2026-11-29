import { Inject, Injectable } from "@nestjs/common";
import { type Configuration, configurationToken } from "../configuration.ts";
import { providerTimeoutMilliseconds, providerUnavailable } from "./provider-unavailable.ts";
import { shippingRatesSchema } from "./rate-schemas.ts";
import type { ShippingRate } from "./rates.ts";

export interface ShipmentDescription {
  readonly destination: { readonly countryCode: string; readonly postalCode: string };
  readonly recipient: { readonly name: string };
  readonly totalWeightGrams: number;
}

@Injectable()
export class ShippingRateClient {
  constructor(@Inject(configurationToken) private readonly configuration: Configuration) {}

  async fetchRates(shipment: ShipmentDescription, currency: string): Promise<ShippingRate[]> {
    const answer = shippingRatesSchema.safeParse(await this.requestRates(shipment));
    if (!answer.success || answer.data.currency !== currency) {
      throw providerUnavailable();
    }
    return answer.data.rates;
  }

  private async requestRates(shipment: ShipmentDescription): Promise<unknown> {
    try {
      const response = await fetch(new URL("/shipping-rates", this.configuration.providerBaseUrl), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(shipment),
        redirect: "error",
        signal: AbortSignal.timeout(providerTimeoutMilliseconds),
      });
      return response.ok ? await response.json() : undefined;
    } catch {
      throw providerUnavailable();
    }
  }
}
