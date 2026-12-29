import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PR_LAYOUT_SPECS } from "./e2e/constants/prLayoutSpecs";
import layout from "./playwright.layout.config";

// Playwright ignores a name that matches no file, so a renamed spec would silently stop running.
const missing = PR_LAYOUT_SPECS.filter((spec) => !existsSync(fileURLToPath(new URL(`./e2e/mocked/${spec}`, import.meta.url))));
if (missing.length > 0) {
  throw new Error(`e2e/constants/prLayoutSpecs.ts names specs that don't exist: ${missing.join(", ")}`);
}

export default { ...layout, testMatch: PR_LAYOUT_SPECS.map((spec) => `**/${spec}`) };
