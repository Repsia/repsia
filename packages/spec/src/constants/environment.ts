export const environmentVariables = {
  mode: "REPSIA_MODE",
  service: "REPSIA_SERVICE",
  codeVersion: "REPSIA_CODE_VERSION",
  configPath: "REPSIA_CONFIG_PATH",
  sampleRate: "REPSIA_SAMPLE_RATE",
  pseudonymKey: "REPSIA_PSEUDONYM_KEY",
  poolUrl: "REPSIA_POOL_URL",
  ingestToken: "REPSIA_INGEST_TOKEN",
  readToken: "REPSIA_READ_TOKEN",
  side: "REPSIA_SIDE",
  snapshotDirectory: "REPSIA_SNAPSHOT_DIR",
  resultsDirectory: "REPSIA_RESULTS_DIR",
} as const;

export const sdkModes = ["off", "capture", "replay"] as const;

export type SdkMode = (typeof sdkModes)[number];
