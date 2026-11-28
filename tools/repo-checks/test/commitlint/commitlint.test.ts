import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repositoryRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const commitlint = fileURLToPath(
  new URL("../../../../node_modules/@commitlint/cli/cli.js", import.meta.url),
);

const lint = (message: string) =>
  spawnSync(process.execPath, [commitlint], {
    cwd: repositoryRoot,
    input: message,
    encoding: "utf8",
  });

describe("commit message policy", () => {
  it.each(["feat: add capture", "fix(pool): reject expired tokens", "chore!: drop a runtime"])(
    "accepts %s",
    (message) => {
      expect(lint(message).status).toBe(0);
    },
  );

  it.each(["added capture", "Feat: add capture", "feature: add capture", "feat:", "WIP"])(
    "rejects %s",
    (message) => {
      expect(lint(message).status).not.toBe(0);
    },
  );
});
