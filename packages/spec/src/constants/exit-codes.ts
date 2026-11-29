import type { Report } from "../types/contracts.ts";

export const exitCodes = {
  noUnexpectedChange: 0,
  changesDetected: 1,
  inconclusive: 2,
  usageOrConfigurationError: 3,
} as const;

export type ExitCode = (typeof exitCodes)[keyof typeof exitCodes];

export const exitCodeByVerdict: Readonly<Record<Report["verdict"], ExitCode>> = {
  pass: exitCodes.noUnexpectedChange,
  "changes-detected": exitCodes.changesDetected,
  inconclusive: exitCodes.inconclusive,
  error: exitCodes.usageOrConfigurationError,
};
