import type { Side } from "../types/contracts.ts";

export const shadowIdHeader = "x-shadow-id";

export const replaySides = ["base", "baseNoise", "head"] as const satisfies readonly Side[];

export const configFileName = "repsia.config.json";

export const snapshotLayout = {
  manifestFileName: "manifest.json",
  recordsDirectoryName: "records",
} as const;

export const documentFileExtension = ".json";

export const unfinishedFileSuffix = ".tmp";
