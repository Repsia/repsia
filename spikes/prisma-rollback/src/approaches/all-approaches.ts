import { extensionRouting } from "./extension-routing.ts";
import { failClosedPinnedConnection, pinnedConnection } from "./pinned-connection.ts";
import type { Approach } from "./replay-runtime.ts";

export const approaches: readonly Approach[] = [
  extensionRouting,
  pinnedConnection,
  failClosedPinnedConnection,
];

export const recommendedApproach: Approach["id"] = "C";
