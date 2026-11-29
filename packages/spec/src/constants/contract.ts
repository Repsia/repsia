export const specVersion = "0.1.0";

export const credentialHeaderNames = [
  "authorization",
  "cookie",
  "set-cookie",
  "proxy-authorization",
] as const;

export const limits = {
  bodyBytes: 1_048_576,
  base64BodyCharacters: 1_398_104,
  recordBytes: 8_388_608,
  batchBytes: 33_554_432,
  jsonDepth: 32,
  headers: 200,
  headerValues: 100,
  outboundCalls: 200,
  events: 200,
  entities: 500,
  batchRecords: 100,
  snapshotRecords: 10_000,
  exampleShadowIds: 5,
} as const;

export const tokenScopes = ["ingest", "read"] as const;

export type TokenScope = (typeof tokenScopes)[number];
