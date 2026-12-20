import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import { floatingPromisesRule } from "./eslint/floatingPromisesRule.mjs";

export default tseslint.config(
  { ignores: ["*.config.js"] },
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
  // Jest loads its resolver, and Expo its config plugin and Metro its config, with Node's require, like the *.config.js files.
  { files: ["jest/resolver.js", "app.plugin.js", "metro.js", "metroCacheRoot.js"], rules: { "@typescript-eslint/no-require-imports": "off" } },
  floatingPromisesRule(import.meta.dirname),
);
