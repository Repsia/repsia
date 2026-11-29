import { createHash } from "node:crypto";

export interface SeededRandom {
  integerBelow(limit: number): number;
  integerBetween(minimum: number, maximum: number): number;
  pick<Item>(items: readonly Item[]): Item;
  hexadecimal(length: number): string;
}

export function createSeededRandom(seed: string): SeededRandom {
  let draws = 0;
  const nextDigest = (): Buffer => {
    draws += 1;
    return createHash("sha256")
      .update(JSON.stringify([seed, draws]))
      .digest();
  };
  const integerBelow = (limit: number): number => nextDigest().readUInt32BE(0) % limit;
  return {
    integerBelow,
    integerBetween: (minimum, maximum) => minimum + integerBelow(maximum - minimum + 1),
    pick: <Item>(items: readonly Item[]): Item => {
      const item = items[integerBelow(items.length)];
      if (item === undefined) {
        throw new Error("Cannot pick from an empty list");
      }
      return item;
    },
    hexadecimal: (length) => nextDigest().toString("hex").slice(0, length),
  };
}
