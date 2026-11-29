export type JsonValue = null | boolean | number | string | JsonValue[] | JsonObject;

export interface JsonObject {
  [key: string]: JsonValue;
}

export type SpecVersion = string;
export type Identifier = string;
export type ServiceName = string;
export type CodeVersion = string;
export type Timestamp = string;
export type Method = string;
export type RequestPath = string;
export type RouteTemplate = string;
export type Body = JsonBody | TextBody | Base64Body;
export type HttpUrl = string;
export type EventName = string;
export type EntityType = string;
export type RuleId = string;
export type ContentHash = string;
export type Sha256Hex = string;
export type RelativePath = string;
export type FieldPath = string;
export type Target =
  "response.status" | "response.headers" | "response.body" | "entities" | "events" | "outbound";
export type Side = "base" | "baseNoise" | "head";
export type CredentialHeaderName = string;
export type NormalizationRule = SimpleNormalizationRule | RoundingNormalizationRule;

export interface CaptureRecord {
  specVersion: SpecVersion;
  shadowId: Identifier;
  service: ServiceName;
  codeVersion: CodeVersion;
  capturedAt: Timestamp;
  inbound: InboundRequest;
  outbound: OutboundCall[];
  events: CapturedEvent[];
  result: CaptureResult;
  scrub: ScrubSummary;
  extensions?: Extensions;
}
export interface InboundRequest {
  method: Method;
  path: RequestPath;
  route: RouteTemplate;
  query: QueryParameters;
  headers: HeaderMap;
  body?: Body;
}
export interface QueryParameters {
  [k: string]: string[];
}
export interface HeaderMap {
  [k: string]: string[];
}
export interface JsonBody {
  encoding: "json";
  byteLength: number;
  value: JsonValue;
}
export interface TextBody {
  encoding: "text";
  byteLength: number;
  value: string;
}
export interface Base64Body {
  encoding: "base64";
  byteLength: number;
  value: string;
}
export interface OutboundCall {
  sequence: number;
  method: Method;
  url: HttpUrl;
  request: HttpRequestContent;
  response: HttpResponse;
  durationMs: number;
}
export interface HttpRequestContent {
  headers: HeaderMap;
  body?: Body;
}
export interface HttpResponse {
  status: number;
  headers: HeaderMap;
  body?: Body;
}
export interface CapturedEvent {
  name: EventName;
  payload: JsonValue;
}
export interface CaptureResult {
  response: HttpResponse;
  outcome: Outcome;
}
export interface Outcome {
  entities: OutcomeEntity[];
}
export interface OutcomeEntity {
  type: EntityType;
  key: string;
  data: JsonObject;
}
export interface ScrubSummary {
  rulesetVersion: string;
  appliedRules: AppliedScrubRule[];
}
export interface AppliedScrubRule {
  ruleId: RuleId;
  count: number;
}
export interface Extensions {
  [k: string]: JsonValue;
}
export interface MatchKey {
  method: Method;
  url: HttpUrl;
  bodyHash: Sha256Hex;
  ordinal: number;
}
export interface OutboundAttempt {
  sequence: number;
  matchKey: MatchKey;
  method: Method;
  url: HttpUrl;
  request: HttpRequestContent;
}
export interface Route {
  method: Method;
  route: RouteTemplate;
}
export interface LineRange {
  start: number;
  end: number;
}
export interface CoverageGap {
  path: RelativePath;
  lines: LineRange[];
}
export interface SnapshotFilters {
  capturedFrom?: Timestamp;
  capturedUntil?: Timestamp;
  codeVersions?: CodeVersion[];
  routes?: Route[];
  limit?: number;
}
export interface CoverageMap {
  specVersion: SpecVersion;
  codeVersion: CodeVersion;
  requests: RequestCoverage[];
  extensions?: Extensions;
}
export interface RequestCoverage {
  shadowId: Identifier;
  files: FileCoverage[];
}
export interface FileCoverage {
  path: RelativePath;
  lines: LineRange[];
}
export interface IngestBatch {
  records: CaptureRecord[];
}
export interface IngestResult {
  accepted: number;
  rejected: RejectedRecord[];
}
export interface RejectedRecord {
  index: number;
  shadowId?: Identifier;
  reason: "duplicate" | "unscrubbed" | "too-large" | "quota-exceeded";
}
export interface NormalizationConfig {
  specVersion: SpecVersion;
  rules: NormalizationRule[];
  extensions?: Extensions;
}
export interface SimpleNormalizationRule {
  id: RuleId;
  target: Target;
  entityType?: EntityType;
  eventName?: EventName;
  path: FieldPath;
  action: "ignore" | "mask-uuid" | "mask-timestamp" | "unordered-array";
}
export interface RoundingNormalizationRule {
  id: RuleId;
  target: Target;
  entityType?: EntityType;
  eventName?: EventName;
  path: FieldPath;
  action: "round-number";
  decimals: number;
}
export interface PoolError {
  code:
    | "invalid-request"
    | "unauthorized"
    | "forbidden"
    | "not-found"
    | "expired"
    | "too-large"
    | "rate-limited"
    | "unavailable"
    | "internal";
  message: string;
}
export interface PoolHealth {
  status: "ok" | "degraded";
  specVersion: SpecVersion;
}
export interface ProjectConfig {
  specVersion: SpecVersion;
  service: ServiceName;
  commands: ServiceCommands;
  healthCheck: HealthCheck;
  portVariable: string;
  outcomeResolvers: OutcomeResolverRegistration[];
  replay: ReplayConfig;
  normalization?: NormalizationConfig;
  scrubRules: ScrubRules;
  extensions?: Extensions;
}
export interface ServiceCommands {
  install: Command;
  build: Command;
  start: Command;
}
export interface Command {
  argv: string[];
  timeoutMs: number;
}
export interface HealthCheck {
  path: RequestPath;
  intervalMs: number;
  timeoutMs: number;
}
export interface OutcomeResolverRegistration {
  method: Method;
  route: RouteTemplate;
  module: RelativePath;
  exportName: string;
}
export interface ReplayConfig {
  database: ReplayDatabase;
}
export interface ReplayDatabase {
  urlVariable: string;
  allowlist: ReplayDatabaseTarget[];
}
export interface ReplayDatabaseTarget {
  host: string;
  port: number;
  database: string;
}
export interface ScrubRules {
  specVersion: SpecVersion;
  rulesetVersion: string;
  defaultAction: "keep" | "remove";
  rules: ScrubRule[];
  extensions?: Extensions;
}
export interface ScrubRule {
  id: RuleId;
  target:
    | "inbound.path"
    | "inbound.query"
    | "inbound.headers"
    | "inbound.body"
    | "outbound.url"
    | "outbound.request.headers"
    | "outbound.request.body"
    | "outbound.response.headers"
    | "outbound.response.body"
    | "events.payload"
    | "result.response.headers"
    | "result.response.body"
    | "result.outcome.entities";
  entityType?: EntityType;
  eventName?: EventName;
  selector: PathSelector | DetectorSelector;
  action: "keep" | "remove" | "redact" | "pseudonymize";
}
export interface PathSelector {
  path: FieldPath;
}
export interface DetectorSelector {
  detector: "email" | "phone" | "payment-card" | "iban" | "jwt" | "ip-address";
}
export interface ReplayResult {
  specVersion: SpecVersion;
  shadowId: Identifier;
  side: Side;
  response?: HttpResponse;
  outcome: Outcome;
  events: CapturedEvent[];
  outbound: OutboundAttempt[];
  unrecordedOutbound: OutboundAttempt[];
  error?: ReplayError;
  timings: ReplayTimings;
  coverage?: CoverageReference;
  extensions?: Extensions;
}
export interface ReplayError {
  code:
    | "service-error"
    | "timeout"
    | "guard-failed"
    | "bypass-attempt"
    | "unrecorded-call"
    | "outcome-resolver-failed"
    | "internal";
  message: string;
}
export interface ReplayTimings {
  startedAt: Timestamp;
  durationMs: number;
}
export interface CoverageReference {
  reference: RelativePath;
}
export interface Report {
  specVersion: SpecVersion;
  runId: Identifier;
  verdict: "pass" | "changes-detected" | "inconclusive" | "error";
  service: ServiceName;
  metadata: RunMetadata;
  endpoints: EndpointChanges[];
  unreliableRequests: UnreliableRequest[];
  unrecordedCalls: UnrecordedCall[];
  coverageGaps: CoverageGap[];
  truncated: boolean;
  error?: RunError;
  intent?: Intent;
  extensions?: Extensions;
}
export interface RunMetadata {
  snapshotId?: Identifier;
  baseCodeVersion: CodeVersion;
  headCodeVersion: CodeVersion;
  configHash?: ContentHash;
  toolVersion: string;
  startedAt: Timestamp;
  finishedAt: Timestamp;
  requestCounts: RequestCounts;
}
export interface RequestCounts {
  selected: number;
  replayed: number;
  failed: number;
  unreliable: number;
}
export interface EndpointChanges {
  method: Method;
  route: RouteTemplate;
  requestCount: number;
  changes: FieldChange[];
}
export interface FieldChange {
  target: Target;
  entityType?: EntityType;
  eventName?: EventName;
  path: FieldPath;
  kind: "added" | "removed" | "changed";
  count: number;
  exampleShadowIds: Identifier[];
}
export interface UnreliableRequest {
  shadowId: Identifier;
  reason: "noisy" | "replay-error" | "unrecorded-call" | "missing-result";
}
export interface UnrecordedCall {
  method: Method;
  url: HttpUrl;
  count: number;
  sides: Side[];
  exampleShadowIds: Identifier[];
}
export interface RunError {
  code:
    | "configuration"
    | "snapshot-unavailable"
    | "build-failed"
    | "boot-failed"
    | "replay-failed"
    | "internal";
  message: string;
}
export interface Intent {}
export interface SelectionResult {
  specVersion: SpecVersion;
  snapshotId: Identifier;
  baseCodeVersion: CodeVersion;
  headCodeVersion: CodeVersion;
  strategy: string;
  selected: SelectedRequest[];
  gaps: CoverageGap[];
  extensions?: Extensions;
}
export interface SelectedRequest {
  shadowId: Identifier;
  reason: "changed-lines" | "control" | "all";
}
export interface SnapshotManifest {
  specVersion: SpecVersion;
  snapshotId: Identifier;
  service: ServiceName;
  createdAt: Timestamp;
  filters: SnapshotFilters;
  records: SnapshotEntry[];
  extensions?: Extensions;
}
export interface SnapshotEntry {
  shadowId: Identifier;
  contentHash: ContentHash;
}
export interface SnapshotRequest {
  service: ServiceName;
  filters: SnapshotFilters;
}
