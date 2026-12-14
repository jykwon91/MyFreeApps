import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import { platformNeutral } from "./eslint/platformNeutral.js";
import { noSourceTagGuard, NO_SOURCE_ALLOWED_FILES } from "./eslint/noSourceTagGuard.js";

export default tseslint.config(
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
  platformNeutral,
  ...noSourceTagGuard(NO_SOURCE_ALLOWED_FILES),
);
