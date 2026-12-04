const SOURCE_FILES = ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}"];

/**
 * Flat-config block shared by every phone app: a promise nothing handles is an error. Native modules turn
 * synchronous calls into async ones between SDKs (expo-file-system's `write` and `move`), and a call left
 * unawaited then skips its try/catch without any type error. Needs type information, so it takes the
 * folder holding the package's tsconfig.json, and goes after typescript-eslint's recommended configs, which
 * register the plugin. Tests are left out.
 */
export function floatingPromisesRule(tsconfigRootDir) {
  return {
    files: SOURCE_FILES,
    ignores: ["src/__tests__/**"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir } },
    rules: { "@typescript-eslint/no-floating-promises": "error" },
  };
}
