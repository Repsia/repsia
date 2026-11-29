import type { SeededRandom } from "./seeded-random.ts";

const unassignedIssuerPrefix = "000000";

export function createUnissuableCardNumber(random: SeededRandom): string {
  const account = Array.from({ length: 9 }, () => random.integerBelow(10)).join("");
  const payload = `${unassignedIssuerPrefix}${account}`;
  return `${payload}${String(luhnCheckDigit(payload))}`;
}

function luhnCheckDigit(payload: string): number {
  const sum = [...payload].reverse().reduce((total, digit, index) => {
    const weighted = Number(digit) * (index % 2 === 0 ? 2 : 1);
    return total + (weighted > 9 ? weighted - 9 : weighted);
  }, 0);
  return (10 - (sum % 10)) % 10;
}
