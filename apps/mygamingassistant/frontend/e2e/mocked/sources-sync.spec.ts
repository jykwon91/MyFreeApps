/**
 * Sources page sync (/sources): Sync now is disabled with a spinner the moment it is clicked, the
 * row's chip follows the persisted sync job (Queued → Syncing → Succeeded / Failed), a finished
 * sync toasts its counts and refreshes the list, a failure says why by its code with the action
 * that helps (Retry, or Edit scope), a failed list refresh keeps the rows, a reload picks a running
 * sync back up from the source's latest job, and the phone layout keeps 44px targets. The operator is signed in with a fixture token; `/users/me`, `/sources` and the sync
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

const counts = (video_count: number, chapter_count: number, error_count = 0) => ({
  video_count,
  chapter_count,
  error_count,
  skipped_count: 0,
  abandoned_count: 0,
});

function job(patch: Partial<SourceSyncJob> = {}): SourceSyncJob {
  const now = new Date().toISOString();
  return {
    id: jobId(0),
    source_id: SOURCE_ID,
    status: "queued",
    stats: counts(0, 0),
    error_code: null,
    error: null,
    created_at: now,
    started_at: null,
    finished_at: null,
    last_activity_at: now,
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
// Named "<visible text>: <source url>", the busy text included.
const syncButton = (page: Page) => row(page).getByRole("button", { name: /^(Sync now|Starting…|Syncing…): / });
const chip = (page: Page) => row(page).getByTestId("source-sync-chip");

test("Sync: in-flight button, Syncing chip with progress, then Succeeded with a toast and a fresh list", async ({ page }) => {
  const api = newApi();
  let release = () => {};
  api.holdSync = new Promise((resolve) => (release = resolve));
  api.jobReads = [running({ stats: counts(1, 2) }), finished("succeeded", { stats: counts(2, 4) })];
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

test("a failed sync says why by its code, and Retry starts a new one with focus on the chip", async ({ page }) => {
  const api = newApi();
  const reason = "Could not list the source's videos (DownloadError).";
  api.jobReads = [running(), finished("failed", { error_code: "list_failed", error: reason })];
  await mockSources(page, api);

  await page.goto(PAGE);
  await syncButton(page).click();
  await expect(chip(page)).toHaveAttribute("data-status", "failed", { timeout: FINISH_TIMEOUT_MS });
  const notice = row(page).getByTestId("sync-failure-notice");
  await expect(notice).toContainText("Last sync failed just now: YouTube didn't return this source's video list.");
  await expect(notice).toContainText(`Details: ${reason}`);
  await expect(
    page.getByText(
      "Sync failed — YouTube didn't return this source's video list. It may be temporary, or the link may no longer work.",
      { exact: true },
    ),
  ).toBeVisible();

  api.jobReads = [running()];
  await row(page).getByRole("button", { name: "Retry sync" }).click();
  await expect.poll(() => api.syncPosts).toBe(2);
  await expect(chip(page)).toHaveAttribute("data-status", /queued|running/);
  await expect(notice).toHaveCount(0);
  await expect(chip(page)).toBeFocused();
});

test("an unusable scope offers Edit scope instead of Retry", async ({ page }) => {
  const api = newApi(finished("failed", { error_code: "scope_invalid", error: "The source's classification scope can't be used." }));
  await mockSources(page, api);

  await page.goto(PAGE);
  await expect(chip(page)).toHaveAttribute("data-status", "failed");
  await expect(row(page).getByRole("button", { name: "Retry sync" })).toHaveCount(0);
  await row(page).getByRole("button", { name: "Edit scope" }).click();
  await expect(row(page).getByRole("button", { name: "Save scope" })).toBeVisible();
});

test("a failed list refresh keeps the rows, with an inline Try again", async ({ page }) => {
  const api = newApi(running());
  await mockSources(page, api);
  await page.goto(PAGE);
  await expect(row(page)).toHaveCount(1);

  // Fail the list first, then let the job finish: its completion refreshes the list, and that
  // refresh fails. (Finishing the job before this route exists races the first poll.)
  await page.route("**/api/sources", (route) => route.fulfill({ status: 503, json: { detail: "down" } }));
  api.jobReads = [finished("succeeded", { stats: counts(1, 1) })];
  await expect(page.getByTestId("sources-refresh-failed")).toBeVisible({ timeout: FINISH_TIMEOUT_MS });
  await expect(row(page)).toHaveCount(1);
  await expect(page.getByText("Failed to load sources.")).toHaveCount(0);
});

test("a reload picks a running sync back up from the source's latest job", async ({ page }) => {
  const api = newApi(running());
  api.jobReads = [running(), finished("succeeded", { stats: counts(3, 6, 1) })];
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

test("phone: Sync, Retry and the add form's controls are full touch targets", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const api = newApi(finished("failed", { error_code: "stale", error: "The sync stopped without finishing (the server restarted or crashed)." }));
  await mockSources(page, api);

  await page.goto(PAGE);
  await expect(chip(page)).toHaveAttribute("data-status", "failed");
  const targets = [
    ["Sync now", syncButton(page)],
    ["Retry sync", row(page).getByRole("button", { name: "Retry sync" })],
    ["Type", page.getByLabel("Type")],
    ["URL", page.getByLabel("URL")],
    ["Add source", page.getByRole("button", { name: "Add source" })],
  ] as const;
  for (const [name, target] of targets) {
    const box = await target.boundingBox();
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
