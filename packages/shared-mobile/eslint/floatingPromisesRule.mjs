import tseslint from "typescript-eslint";

const SOURCE_FILES = ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}"];

/**
 * Flat-config block shared by every phone app: a promise nothing handles is an error. Native modules turn
 * synchronous calls into async ones between SDKs (expo-file-system's `write` and `move`), and a call left
 * unawaited then skips its try/catch without any type error. Needs type information, so it takes the
 * folder holding the package's tsconfig.json. Tests are left out.
 */
export function floatingPromisesRule(tsconfigRootDir) {
  return {
    files: SOURCE_FILES,
    ignores: ["src/__tests__/**"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir } },
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: { "@typescript-eslint/no-floating-promises": "error" },
  };
}
