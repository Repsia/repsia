import type { SeededRandom } from "./seeded-random.ts";

const givenNames = ["Ada", "Bruno", "Carmen", "Dmitri", "Elena", "Farid", "Grace", "Hiro"];
const familyNames = ["Alvarez", "Bennett", "Castillo", "Dubois", "Eriksen", "Fontaine", "Garcia"];
const areaCodes = ["202", "312", "415", "416", "604", "646"];

export function createSyntheticCustomer(random: SeededRandom) {
  const givenName = random.pick(givenNames);
  const familyName = random.pick(familyNames);
  const mailbox = `${givenName}.${familyName}.${String(random.integerBelow(10_000))}`;
  const lineNumber = String(random.integerBelow(100)).padStart(2, "0");
  return {
    name: `${givenName} ${familyName}`,
    email: `${mailbox.toLowerCase()}@example.com`,
    phone: `+1-${random.pick(areaCodes)}-555-01${lineNumber}`,
  };
}
