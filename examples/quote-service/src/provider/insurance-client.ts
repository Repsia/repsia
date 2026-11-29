import { Inject, Injectable } from "@nestjs/common";
import axios from "axios";
import { type Configuration, configurationToken } from "../configuration.ts";
import { providerTimeoutMilliseconds, providerUnavailable } from "./provider-unavailable.ts";
import { insuranceQuoteSchema } from "./rate-schemas.ts";
import type { InsuranceRate } from "./rates.ts";

export interface InsuredValue {
  readonly declaredValue: string;
  readonly currency: string;
  readonly contact: { readonly email: string };
}

@Injectable()
export class InsuranceClient {
  constructor(@Inject(configurationToken) private readonly configuration: Configuration) {}

  async fetchRate(insured: InsuredValue): Promise<InsuranceRate> {
    const answer = insuranceQuoteSchema.safeParse(await this.requestRate(insured));
    if (!answer.success || answer.data.currency !== insured.currency) {
      throw providerUnavailable();
    }
    return { serviceLevel: answer.data.serviceLevel, amount: answer.data.amount };
  }

  private async requestRate(insured: InsuredValue): Promise<unknown> {
    try {
      const response = await axios.post<unknown>("/insurance-quotes", insured, {
        baseURL: this.configuration.providerBaseUrl,
        timeout: providerTimeoutMilliseconds,
        maxRedirects: 0,
        proxy: false,
      });
      return response.data;
    } catch {
      throw providerUnavailable();
    }
  }
}
