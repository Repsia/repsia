import type { CaptureRecord, ScrubRules } from "../types/contracts.ts";

export type UnscrubbedCapture = Omit<CaptureRecord, "scrub">;

export interface ScrubEngine {
  scrub(capture: UnscrubbedCapture, rules: ScrubRules): Promise<CaptureRecord>;
}
