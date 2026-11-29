import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores([
    "**/dist/",
    "**/.tsbuild/",
    "**/coverage/",
    "examples/",
    "spikes/",
    "tools/repo-checks/test/fixtures/",
    "packages/spec/generated/",
    "packages/spec/src/types/",
  ]),
  js.configs.recommended,
  {
    files: ["**/*.{ts,tsx,mts,cts}"],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          "ts-expect-error": { descriptionFormat: "^: .{10,}$" },
          "ts-ignore": true,
          "ts-nocheck": true,
          "ts-check": true,
          minimumDescriptionLength: 10,
        },
      ],
      "@typescript-eslint/switch-exhaustiveness-check": "error",
    },
  },
);
