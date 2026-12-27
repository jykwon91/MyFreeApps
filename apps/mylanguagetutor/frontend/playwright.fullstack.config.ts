import { defineConfig, devices } from "@playwright/test";
import {
  BACKEND_PORT,
  E2E_ADMIN_EMAIL,
  E2E_ADMIN_PASSWORD_HASH,
  FRONTEND_PORT,
} from "./e2e/full-stack/constants";

/**
 * The full-stack suite: the real website against the real backend and database, with only Claude
 * replaced by the backend's scripted fake (APP_FAKE_CLAUDE). A change to the SSE payload, a refusal
 * code or a schema field that only one side made fails here, where the mocked specs' hand-written
 * stubs would both still pass. Needs a Postgres reachable through DATABASE_URL / DATABASE_URL_SYNC
 * with the migrations applied (`alembic upgrade head`), plus SECRET_KEY and ENCRYPTION_KEY.
 */
for (const name of ["DATABASE_URL", "DATABASE_URL_SYNC"]) {
  // Without these the backend falls back to backend/.env, the developer's own database, and this suite
  // would leave its committed-password admin account in it.
  if (!process.env[name]) throw new Error(`${name} must be set to a throwaway database before running the full-stack suite.`);
}

const frontendURL = `http://127.0.0.1:${FRONTEND_PORT}`;
const backendURL = `http://127.0.0.1:${BACKEND_PORT}`;

export default defineConfig({
  testDir: "./e2e/full-stack",
  outputDir: "./e2e/test-results/full-stack",
  // One database and one signed-in account: specs share them, so they run one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: { baseURL: frontendURL, trace: "on-first-retry", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: `uv run uvicorn app.main:app --host 127.0.0.1 --port ${BACKEND_PORT}`,
      cwd: "../backend",
      url: `${backendURL}/health`,
      reuseExistingServer: false,
      stdout: "ignore",
      timeout: 60_000,
      env: {
        PYTHONPATH: ".",
        ENVIRONMENT: "development",
        APP_FAKE_CLAUDE: "1",
        APP_ENABLE_TEST_HELPERS: "1",
        ANTHROPIC_API_KEY: "e2e-key-never-sent-anywhere",
        SEED_ADMIN_EMAIL: E2E_ADMIN_EMAIL,
        SEED_ADMIN_PASSWORD_HASH: E2E_ADMIN_PASSWORD_HASH,
        MINIO_SKIP_STARTUP_CHECK: "true",
        TURNSTILE_SECRET_KEY: "",
        CORS_ORIGINS: JSON.stringify([frontendURL]),
        FRONTEND_URL: frontendURL,
      },
    },
    {
      command: `npm run dev -- --port ${FRONTEND_PORT} --strictPort --host 127.0.0.1`,
      url: frontendURL,
      reuseExistingServer: false,
      stdout: "ignore",
      timeout: 60_000,
      env: { VITE_API_TARGET: backendURL },
    },
  ],
});
