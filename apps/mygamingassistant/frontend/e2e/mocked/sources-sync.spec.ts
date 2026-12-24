/**
 * Sources page sync (/sources): Sync now is disabled with a spinner the moment it is clicked, the
 * row's chip follows the persisted sync job (Queued → Syncing → Succeeded / Failed), a finished
 * sync toasts its counts and refreshes the list, a failure shows its reason with a Retry, a reload
 * picks a running sync back up from the source's latest job, and the phone layout keeps 44px
 * targets. The operator is signed in with a fixture token; `/users/me`, `/sources` and the sync
 * job API are mocked; every other /api call answers 404. No backend needed.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts sources-sync
 */
import type { Page } from "@playwright/test";
import { expect, test } from "@platform/ui/test-support/crashGuard";
import { MIN_TOUCH_TARGET } from "@platform/ui/test-support/constants/minTouchTarget";
import type { Source } from "../../src/types/source";
import type { SourceSyncJob } from "../../src/types/sourceSyncJob";

const PAGE = "/sources";
const SOURCE_ID = "5a5a5a5a-0000-4000-8000-000000000001";
/** A JWT-shaped fixture (never signed; the app only reads `exp`). */
const FIXTURE_TOKEN = [
  Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64"),
  Buffer.from(JSON.stringify({ sub: "fixture-operator", exp: 4102444800 })).toString("base64"),
  "fixture-signature",
].join(".");
// Two polls (3 s apart) plus slack.
const FINISH_TIMEOUT_MS = 10_000;

interface Api {
  source: Source;
  /** What each GET of the job returns, in order; the last one repeats. */
  jobReads: SourceSyncJob[];
  syncPosts: number;
  sourceListReads: number;
  /** While set, POST /sync waits on it (to see the button's in-flight state). */
  holdSync: Promise<void> | null;
}

/** The job POST /sync number `n` returns (0 is the one a source starts with). */
function jobId(n: number): string {
  return `6b6b6b6b-0000-4000-8000-${n.toString().padStart(12, "0")}`;
}

function job(patch: Partial<SourceSyncJob> = {}): SourceSyncJob {
  return {
    id: jobId(0),
    source_id: SOURCE_ID,
    status: "queued",
    stats: { video_count: 0, chapter_count: 0, error_count: 0 },
    error: null,
    created_at: new Date().toISOString(),
    started_at: null,
    finished_at: null,
    ...patch,
  };
}

const running = (patch: Partial<SourceSyncJob> = {}) =>
  job({ status: "running", started_at: new Date().toISOString(), ...patch });

const finished = (status: "succeeded" | "failed", patch: Partial<SourceSyncJob> = {}) =>
  running({ status, finished_at: new Date().toISOString(), ...patch });

function newApi(latest: SourceSyncJob | null = null): Api {
  return {
    source: {
      id: SOURCE_ID,
      kind: "youtube_playlist",
      config_json: { url: "https://www.youtube.com/playlist?list=PLfixture" },
      game_hint: null,
      map_hint: null,
      last_synced_at: null,
      created_at: "2026-12-01T00:00:00Z",
      latest_sync_job: latest,
    },
    jobReads: [],
    syncPosts: 0,
    sourceListReads: 0,
    holdSync: null,
  };
}

async function mockSources(page: Page, api: Api): Promise<void> {
  await page.addInitScript((token) => window.localStorage.setItem("token", token), FIXTURE_TOKEN);
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    (route) => route.fulfill({ status: 404, json: { detail: "Not Found" } }),
  );
  await page.route("**/api/users/me", (route) =>
    route.fulfill({
      json: { id: "fixture-operator", email: "operator@fixture.example", is_active: true, is_superuser: true, is_verified: true },
    }),
  );
  await page.route("**/api/sources", (route) => {
    api.sourceListReads += 1;
    return route.fulfill({ json: [api.source] });
  });
  await page.route(`**/api/sources/${SOURCE_ID}/sync`, async (route) => {
    api.syncPosts += 1;
    if (api.holdSync !== null) await api.holdSync;
    const queued = job({ id: jobId(api.syncPosts) });
    // Like the backend: the new job is the source's latest from now on.
    api.source = { ...api.source, latest_sync_job: queued };
    return route.fulfill({ status: 202, json: queued });
  });
  await page.route(`**/api/sources/${SOURCE_ID}/sync-jobs/*`, (route) => {
    const next = api.jobReads.length > 1 ? api.jobReads.shift() : api.jobReads[0];
    if (next === undefined) return route.fulfill({ status: 500, json: { detail: "no job read queued" } });
    const read = { ...next, id: new URL(route.request().url()).pathname.split("/").pop() ?? next.id };
    if (read.status !== "queued" && read.status !== "running") api.source = { ...api.source, latest_sync_job: read };
    return route.fulfill({ json: read });
  });
}

const row = (page: Page) => page.getByTestId("source-row");
const syncButton = (page: Page) => row(page).getByRole("button", { name: "Sync now" });
const chip = (page: Page) => row(page).getByTestId("source-sync-chip");

test("Sync: in-flight button, Syncing chip with progress, then Succeeded with a toast and a fresh list", async ({ page }) => {
  const api = newApi();
  let release = () => {};
  api.holdSync = new Promise((resolve) => (release = resolve));
  api.jobReads = [running({ stats: { video_count: 1, chapter_count: 2, error_count: 0 } }), finished("succeeded", { stats: { video_count: 2, chapter_count: 4, error_count: 0 } })];
  await mockSources(page, api);

  await page.goto(PAGE);
  await expect(syncButton(page)).toBeEnabled();
  await expect(chip(page)).toHaveCount(0);

  await syncButton(page).click();
  // The moment it is clicked: disabled, with a spinner, before the server has answered.
  await expect(syncButton(page)).toBeDisabled();
  await expect(syncButton(page)).toContainText("Starting…");
  release();

  await expect(chip(page)).toHaveAttribute("data-status", /queued|running/);
  await expect(syncButton(page)).toBeDisabled();
  await expect(row(page).getByText("So far: 1 videos, 2 lineups")).toBeVisible({ timeout: FINISH_TIMEOUT_MS });
  await expect(chip(page)).toHaveAttribute("data-status", "succeeded", { timeout: FINISH_TIMEOUT_MS });
  await expect(chip(page)).toContainText("Succeeded");
  await expect(page.getByText("Sync complete — 2 videos, 4 lineups.", { exact: true })).toBeVisible();
  await expect(syncButton(page)).toBeEnabled();
  expect(api.syncPosts).toBe(1);
  // The finished job refreshed the list (its last sync changed).
  await expect.poll(() => api.sourceListReads).toBeGreaterThan(1);
});

test("a failed sync shows its reason, and Retry starts a new one", async ({ page }) => {
  const api = newApi();
  const reason = "Could not list the source's videos (DownloadError).";
  api.jobReads = [running(), finished("failed", { error: reason })];
  await mockSources(page, api);

  await page.goto(PAGE);
  await syncButton(page).click();
  await expect(chip(page)).toHaveAttribute("data-status", "failed", { timeout: FINISH_TIMEOUT_MS });
  await expect(row(page).getByTestId("sync-failure-notice")).toContainText(`Last sync failed: ${reason}`);
  await expect(page.getByText(`Sync failed — ${reason}`, { exact: true })).toBeVisible();

  api.jobReads = [running()];
  await row(page).getByRole("button", { name: "Retry sync" }).click();
  await expect.poll(() => api.syncPosts).toBe(2);
  await expect(chip(page)).toHaveAttribute("data-status", /queued|running/);
  await expect(row(page).getByTestId("sync-failure-notice")).toHaveCount(0);
});

test("a reload picks a running sync back up from the source's latest job", async ({ page }) => {
  const api = newApi(running());
  api.jobReads = [running(), finished("succeeded", { stats: { video_count: 3, chapter_count: 6, error_count: 1 } })];
  await mockSources(page, api);

  await page.goto(PAGE);
  await expect(chip(page)).toHaveAttribute("data-status", "running");
  await expect(chip(page)).toContainText("Syncing");
  await expect(syncButton(page)).toBeDisabled();
  await expect(chip(page)).toHaveAttribute("data-status", "succeeded", { timeout: FINISH_TIMEOUT_MS });
  await expect(page.getByText("Sync complete — 3 videos, 6 lineups, 1 errors.", { exact: true })).toBeVisible();
  expect(api.syncPosts).toBe(0);

  // After another reload the finished job is still shown, from the list alone.
  await page.reload();
  await expect(chip(page)).toHaveAttribute("data-status", "succeeded");
});

test("phone: Sync and Retry are full touch targets", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const api = newApi(finished("failed", { error: "The sync stopped without finishing (the server restarted or crashed)." }));
  await mockSources(page, api);

  await page.goto(PAGE);
  await expect(chip(page)).toHaveAttribute("data-status", "failed");
  for (const name of ["Sync now", "Retry sync"]) {
    const box = await row(page).getByRole("button", { name }).boundingBox();
    expect(box?.height, name).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  }
});

test("the list shows a skeleton of its rows while it loads", async ({ page }) => {
  const api = newApi();
  await mockSources(page, api);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/sources", async (route) => {
    await held;
    return route.fulfill({ json: [api.source] });
  });

  await page.goto(PAGE);
  await expect(page.getByTestId("sources-skeleton")).toBeVisible();
  await expect(page.getByText("Loading", { exact: false })).toHaveCount(0);
  release();
  await expect(row(page)).toHaveCount(1);
  await expect(page.getByTestId("sources-skeleton")).toHaveCount(0);
});
