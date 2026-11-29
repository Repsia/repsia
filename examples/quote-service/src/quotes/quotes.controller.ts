import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { SchemaValidationPipe } from "../http/schema-validation.pipe.ts";
import { type QuoteRequest, quoteRequestSchema } from "./quote-request.ts";
import { QuotesService } from "./quotes.service.ts";

@Controller("quotes")
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Post()
  create(@Body(new SchemaValidationPipe(quoteRequestSchema)) request: QuoteRequest) {
    return this.quotes.create(request);
  }

  @Get(":id")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.quotes.get(id);
  }
}
