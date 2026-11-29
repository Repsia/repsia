import {
  validateCaptureRecord,
  validateCoverageMap,
  validateIngestBatch,
  validateIngestResult,
  validateNormalizationConfig,
  validatePoolError,
  validatePoolHealth,
  validateProjectConfig,
  validateReplayResult,
  validateReport,
  validateScrubRules,
  validateSelectionResult,
  validateSnapshotManifest,
  validateSnapshotRequest,
} from "../generated/validators.js";
import type {
  CaptureRecord,
  CoverageMap,
  IngestBatch,
  IngestResult,
  NormalizationConfig,
  PoolError,
  PoolHealth,
  ProjectConfig,
  ReplayResult,
  Report,
  ScrubRules,
  SelectionResult,
  SnapshotManifest,
  SnapshotRequest,
} from "./types/contracts.ts";

export interface Contracts {
  "capture-record": CaptureRecord;
  "coverage-map": CoverageMap;
  "ingest-batch": IngestBatch;
  "ingest-result": IngestResult;
  "normalization-config": NormalizationConfig;
  "pool-error": PoolError;
  "pool-health": PoolHealth;
  "project-config": ProjectConfig;
  "replay-result": ReplayResult;
  report: Report;
  "scrub-rules": ScrubRules;
  "selection-result": SelectionResult;
  "snapshot-manifest": SnapshotManifest;
  "snapshot-request": SnapshotRequest;
}

export type ContractName = keyof Contracts;

export const contractValidators = {
  "capture-record": validateCaptureRecord,
  "coverage-map": validateCoverageMap,
  "ingest-batch": validateIngestBatch,
  "ingest-result": validateIngestResult,
  "normalization-config": validateNormalizationConfig,
  "pool-error": validatePoolError,
  "pool-health": validatePoolHealth,
  "project-config": validateProjectConfig,
  "replay-result": validateReplayResult,
  report: validateReport,
  "scrub-rules": validateScrubRules,
  "selection-result": validateSelectionResult,
  "snapshot-manifest": validateSnapshotManifest,
  "snapshot-request": validateSnapshotRequest,
} satisfies Record<ContractName, unknown>;

export const contractNames = Object.keys(contractValidators) as ContractName[];
