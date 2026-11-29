import { createHash } from "node:crypto";

export function seededCents(seed: string, input: unknown, spread: number): number {
  const digest = createHash("sha256")
    .update(JSON.stringify([seed, canonical(input)]))
    .digest();
  return digest.readUInt32BE(0) % spread;
}

export function formatCents(cents: number): string {
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, "0");
  return `${String(whole)}.${fraction}`;
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (typeof value !== "object" || value === null) {
    return value;
  }
  const entries = Object.entries(value).sort(([first], [second]) => (first < second ? -1 : 1));
  return Object.fromEntries(entries.map(([key, entry]) => [key, canonical(entry)]));
}
