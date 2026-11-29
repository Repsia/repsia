import { contractValidators, type ContractName, type Contracts } from "./contracts.ts";

export interface ValidationError {
  readonly instancePath: string;
  readonly keyword: string;
  readonly message: string;
}

export type ValidationResult<Document> =
  | { readonly valid: true; readonly document: Document }
  | { readonly valid: false; readonly errors: readonly ValidationError[] };

export function validate<Name extends ContractName>(
  contract: Name,
  document: unknown,
): ValidationResult<Contracts[Name]> {
  const validator = contractValidators[contract];
  if (validator(document)) {
    return { valid: true, document: document as Contracts[Name] };
  }
  const errors = (validator.errors ?? []).map(({ instancePath, keyword, message = keyword }) => ({
    instancePath,
    keyword,
    message,
  }));
  return { valid: false, errors };
}
