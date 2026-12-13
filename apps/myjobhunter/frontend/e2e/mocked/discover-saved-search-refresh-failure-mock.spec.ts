/**
 * No-backend E2E for a Refresh that fails: the toast says why, and the saved search's row keeps the
 * reason after the toast has gone.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import type { Page } from "@playwright/test";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import { toast } from "@platform/ui/test-support/toast";

const DISCOVER_ENDPOINT = /\/api\/discover(\?|$)/;
const SOURCES_ENDPOINT = /\/api\/discover\/sources(\?|$)/;
const REFRESH_ENDPOINT = /\/api\/discover\/sources\/[^/]+\/refresh$/;
const SAVE_FAILED = "We found postings but couldn't save them. This is a problem on our end.";
const PARTIAL = "Some postings couldn't be saved (1). The rest were saved. This is a problem on our end.";

const SOURCE = {
  id: "src-1",
  source: "jsearch",
  name: "Backend roles",
  config: { roles: ["Backend Engineer"] },
  is_active: true,
  fetch_interval_minutes: 1440,
  last_fetched_at: null,
  last_success_at: null,
  last_error_at: null,
  last_error_message: null as string | null,
  consecutive_failures: 0,
  created_at: "2026-11-01T00:00:00Z",
  updated_at: "2026-11-01T00:00:00Z",
};

/** A fake server whose refresh answers `reply`, recording `reason` on the saved search as the API does. */
async function stubFailingRefresh(page: Page, reply: ReturnType<typeof json>, reason: string): Promise<void> {
  let source = SOURCE;
  await stubSignedInShell(page);
  await page.route(SOURCES_ENDPOINT, (route) => route.fulfill(json([source])));
  await page.route(REFRESH_ENDPOINT, (route) => {
    source = { ...SOURCE, consecutive_failures: 1, last_error_message: reason };
    return route.fulfill(reply);
  });
  await page.route(DISCOVER_ENDPOINT, (route) =>
    route.fulfill(json({ items: [], total: 0, has_more: false, state: "inbox", scored_count: 0, total_count: 0 })),
  );
}

const PARTIAL_RESULT = {
  fetch_id: "fetch-1",
  status: "partial",
  fetched_count: 3,
  new_count: 2,
  updated_count: 0,
  duration_ms: 10,
  error_message: PARTIAL,
};

const CASES = [
  { name: "a 500 when nothing could be saved", reply: json({ detail: SAVE_FAILED }, 500), reason: SAVE_FAILED },
  { name: "a partial fetch", reply: json(PARTIAL_RESULT), reason: PARTIAL },
];

for (const { name, reply, reason } of CASES) {
  test(`Refresh answered by ${name} shows a toast and leaves the reason on the row`, async ({ page }) => {
    await stubFailingRefresh(page, reply, reason);

    await page.goto("/discover");
    await page.getByRole("button", { name: "Refresh", exact: true }).click();

    await expect(toast(page, reason)).toBeVisible();
    await expect(page.getByText("Fetch failed")).toBeVisible();
    await expect(toast(page, reason)).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText(reason)).toBeVisible();
  });
}
