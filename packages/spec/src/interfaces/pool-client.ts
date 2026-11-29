import type {
  CaptureRecord,
  Identifier,
  IngestBatch,
  IngestResult,
  PoolHealth,
  SnapshotManifest,
  SnapshotRequest,
} from "../types/contracts.ts";

export interface PoolClient {
  checkHealth(): Promise<PoolHealth>;
  ingest(batch: IngestBatch): Promise<IngestResult>;
  createSnapshot(request: SnapshotRequest): Promise<SnapshotManifest>;
  getSnapshot(snapshotId: Identifier): Promise<SnapshotManifest>;
  downloadSnapshot(snapshotId: Identifier): AsyncIterable<CaptureRecord>;
}
