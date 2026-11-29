import { Module } from "@nestjs/common";
import { ProviderModule } from "../provider/provider.module.ts";
import { PricingReferenceService } from "./pricing-reference.service.ts";
import { QuoteRepository } from "./quote.repository.ts";
import { QuotesController } from "./quotes.controller.ts";
import { QuotesService } from "./quotes.service.ts";

@Module({
  imports: [ProviderModule],
  controllers: [QuotesController],
  providers: [PricingReferenceService, QuoteRepository, QuotesService],
})
export class QuotesModule {}
