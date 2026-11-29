import type { ContractName } from "../contracts.ts";
import {
  loadInvalidFixtures,
  loadValidFixtures,
  type ExpectedViolation,
  type InvalidFixture,
  type ValidFixture,
} from "./fixtures.ts";

export interface ConformanceVerdict {
  readonly valid: boolean;
  readonly errors?: readonly ExpectedViolation[];
}

export type ConformanceValidator = (
  contract: ContractName,
  document: unknown,
) => ConformanceVerdict;

export function findConformanceFailures(validator: ConformanceValidator): string[] {
  return [
    ...loadValidFixtures().flatMap((fixture) => checkValid(validator, fixture)),
    ...loadInvalidFixtures().flatMap((fixture) => checkInvalid(validator, fixture)),
  ];
}

function checkValid(validator: ConformanceValidator, fixture: ValidFixture): string[] {
  const { valid } = validator(fixture.contract, fixture.document);
  return valid ? [] : [`${label(fixture)}: rejected a valid document`];
}

function checkInvalid(validator: ConformanceValidator, fixture: InvalidFixture): string[] {
  const { valid, errors } = validator(fixture.contract, fixture.document);
  if (valid) {
    return [`${label(fixture)}: accepted an invalid document`];
  }
  if (errors === undefined) {
    return [];
  }
  const { instancePath, keyword } = fixture.expected;
  const found = errors.some(
    (error) => error.instancePath === instancePath && error.keyword === keyword,
  );
  return found ? [] : [`${label(fixture)}: no ${keyword} violation at "${instancePath}"`];
}

function label({ contract, name }: ValidFixture): string {
  return `${contract}/${name}`;
}
