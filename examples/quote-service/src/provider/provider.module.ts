import { Module } from "@nestjs/common";
import { InsuranceClient } from "./insurance-client.ts";
import { ShippingRateClient } from "./shipping-rate-client.ts";

@Module({
  providers: [ShippingRateClient, InsuranceClient],
  exports: [ShippingRateClient, InsuranceClient],
})
export class ProviderModule {}
