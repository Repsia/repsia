export class InvalidRequestError extends Error {}

export type JsonObject = Readonly<Record<string, unknown>>;

export function requireObject(value: unknown): JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new InvalidRequestError();
  }
  return value as JsonObject;
}

export function requireText(value: unknown): string {
  if (typeof value !== "string" || value === "") {
    throw new InvalidRequestError();
  }
  return value;
}

export function requireWholeNumber(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new InvalidRequestError();
  }
  return value;
}

export function requireAmountInCents(value: unknown): number {
  const match = /^(\d{1,12})\.(\d{2})$/.exec(requireText(value));
  if (match === null) {
    throw new InvalidRequestError();
  }
  return Number(match[1]) * 100 + Number(match[2]);
}
