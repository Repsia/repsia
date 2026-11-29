import { readdirSync, readFileSync } from "node:fs";
import type { ContractName } from "../contracts.ts";
import type { ValidationError } from "../validate.ts";

export interface ValidFixture {
  readonly contract: ContractName;
  readonly name: string;
  readonly document: unknown;
}

export type ExpectedViolation = Pick<ValidationError, "instancePath" | "keyword">;

export interface InvalidFixture extends ValidFixture {
  readonly expected: ExpectedViolation;
}

interface InvalidFixtureFile {
  readonly expected: ExpectedViolation;
  readonly document: unknown;
}

interface FixtureFile {
  readonly contract: ContractName;
  readonly name: string;
  readonly content: unknown;
}

const fixtureDirectory = new URL("../../fixtures/", import.meta.url);

export function loadValidFixtures(): ValidFixture[] {
  return readFixtureFiles("valid").map(({ contract, name, content }) => ({
    contract,
    name,
    document: content,
  }));
}

export function loadInvalidFixtures(): InvalidFixture[] {
  return readFixtureFiles("invalid").map(({ contract, name, content }) => ({
    contract,
    name,
    ...(content as InvalidFixtureFile),
  }));
}

export function readFixtureJson(path: string): unknown {
  return JSON.parse(readFileSync(new URL(path, fixtureDirectory), "utf8"));
}

function readFixtureFiles(group: "valid" | "invalid"): FixtureFile[] {
  return listDirectory(`${group}/`).flatMap((contract) =>
    listDirectory(`${group}/${contract}/`).map((fileName) => ({
      contract: contract as ContractName,
      name: fileName.replace(".json", ""),
      content: readFixtureJson(`${group}/${contract}/${fileName}`),
    })),
  );
}

function listDirectory(path: string): string[] {
  return readdirSync(new URL(path, fixtureDirectory)).sort();
}
