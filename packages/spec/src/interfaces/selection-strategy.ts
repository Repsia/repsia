import type {
  CodeVersion,
  CoverageGap,
  CoverageMap,
  SelectionResult,
  SnapshotManifest,
} from "../types/contracts.ts";

export interface SelectionInput {
  readonly snapshot: SnapshotManifest;
  readonly baseCodeVersion: CodeVersion;
  readonly headCodeVersion: CodeVersion;
  readonly changedLines: readonly CoverageGap[];
  readonly coverage?: CoverageMap;
}

export interface SelectionStrategy {
  readonly name: string;
  select(input: SelectionInput): Promise<SelectionResult>;
}
