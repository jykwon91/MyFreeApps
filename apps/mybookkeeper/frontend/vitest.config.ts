import { defineConfig, mergeConfig } from "vitest/config";
import "../../../packages/shared-core/test-support/pinTestEnvironment.cjs";
import viteConfig from "./vite.config";

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.ts"],
      exclude: ["e2e/**", "node_modules/**"],
    },
  }),
);
