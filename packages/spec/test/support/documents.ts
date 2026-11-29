import type { ContractName, Contracts } from "../../src/index.ts";
import { loadValidFixtures } from "../../src/testing/index.ts";

export function validDocument<Name extends ContractName>(
  contract: Name,
  name: string,
): Contracts[Name] {
  const fixture = loadValidFixtures().find(
    (candidate) => candidate.contract === contract && candidate.name === name,
  );
  if (fixture === undefined) {
    throw new Error(`Unknown fixture ${contract}/${name}`);
  }
  return structuredClone(fixture.document) as Contracts[Name];
}
