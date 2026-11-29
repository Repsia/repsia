import type {
  CodeVersion,
  ContentHash,
  Identifier,
  Route,
  ServiceName,
  SnapshotFilters,
  SnapshotManifest,
  Timestamp,
} from "../types/contracts.ts";

export interface RecordMetadata {
  readonly shadowId: Identifier;
  readonly service: ServiceName;
  readonly codeVersion: CodeVersion;
  readonly capturedAt: Timestamp;
  readonly route: Route;
  readonly contentHash: ContentHash;
  readonly payloadKey: string;
  readonly payloadBytes: number;
}

export type InsertOutcome = "inserted" | "duplicate";

export interface MetadataStore {
  insertRecord(record: RecordMetadata): Promise<InsertOutcome>;
  findRecords(service: ServiceName, filters: SnapshotFilters): Promise<RecordMetadata[]>;
  deleteRecordsCapturedBefore(instant: Timestamp): Promise<RecordMetadata[]>;
  saveSnapshot(manifest: SnapshotManifest): Promise<void>;
  findSnapshot(snapshotId: Identifier): Promise<SnapshotManifest | undefined>;
}
