import type { HttpResponse, InboundRequest, OutcomeEntity } from "../types/contracts.ts";

export interface OutcomeResolutionContext<Database> {
  readonly request: InboundRequest;
  readonly response: HttpResponse;
  readonly database: Database;
}

export interface OutcomeResolver<Database = unknown> {
  resolve(context: OutcomeResolutionContext<Database>): Promise<OutcomeEntity[]>;
}
