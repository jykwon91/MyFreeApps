import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import { noSourceTagGuard } from "../api-client/eslint/noSourceTagGuard.js";
import { floatingPromisesRule } from "@platform/mobile/eslint/floatingPromisesRule.mjs";

export default tseslint.config(
  { ignores: [".expo", "dist", "*.config.js"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/no-explicit-any": "error",
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
  {
    files: ["app/**", "src/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["@platform/mobile/test-support/*"], message: "Test helpers are for tests only." }] },
      ],
    },
  },
  ...noSourceTagGuard(),
  floatingPromisesRule(import.meta.dirname),
);
