import { defineConfig, devices } from "@playwright/test";

const frontendPort = process.env.PW_PORT ?? "5173";
const frontendURL = `http://localhost:${frontendPort}`;

// Mocked specs run under playwright.layout.config.ts, without a backend.
// Regexes, because Playwright matches globs anywhere in the absolute path.
const MOCKED_SPECS = /[\\/]e2e[\\/]mocked[\\/]/;
// Specs that change which account sends texts, a setting of the whole server.
// They run one at a time, so none changes it while another depends on it.
const TEXTING_ACCOUNT_SPECS = /[\\/]e2e[\\/]sms-signup(-link)?\.spec\.ts$/;

export default defineConfig({
  testDir: "./e2e",
  testIgnore: MOCKED_SPECS,
  outputDir: "./e2e/test-results",
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Two everywhere: the full real-stack suite (860+ tests) passes at two
  // locally. On GitHub it takes over half an hour at two, so CI also splits it
  // into shards (the matrix in e2e-mybookkeeper.yml), each about a third.
  workers: 2,
  // Ends a CI shard cleanly, with its report, before the workflow step's
  // 35-minute timeout kills it. A green shard needs well under half of this.
  globalTimeout: process.env.CI ? 30 * 60_000 : 0,
  // CI shards write blob reports, which the workflow merges into one HTML report.
  reporter: process.env.CI ? [["dot"], ["blob"]] : "html",
  use: {
    baseURL: frontendURL,
    // Tracing every attempt ("retain-on-failure") made the CI suite ~30% slower
    // and pushed it past globalTimeout, so only retries are traced.
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: [MOCKED_SPECS, TEXTING_ACCOUNT_SPECS],
    },
    {
      name: "chromium-texting-account",
      use: { ...devices["Desktop Chrome"] },
      testMatch: TEXTING_ACCOUNT_SPECS,
      workers: 1,
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${frontendPort}`,
    url: frontendURL,
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
});
