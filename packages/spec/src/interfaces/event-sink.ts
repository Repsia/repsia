import type { CapturedEvent } from "../types/contracts.ts";

export interface EventSink {
  publish(event: CapturedEvent): Promise<void>;
}
