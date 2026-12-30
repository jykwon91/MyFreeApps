/**
 * No-backend E2E: a bar or pill too narrow to show even the start of its text shows the source's initial instead, in a
 * colour that passes 4.5:1 on its fill; one with room shows its text. Needs a real browser, because the
 * switch is a CSS container query.
 *
 * Runs under playwright.layout.config.ts with the API fully mocked.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { CALENDAR_SOURCES } from "@mybookkeeper/api-client/types/calendar/calendar-source";
import { getSourceInitial } from "@mybookkeeper/api-client/constants/calendarSources";
import { drawnContrast } from "./fixtures/drawnContrast";
import { plantAuth, stubWorkspaceShell } from "./fixtures/mockSession";

const MIN_LABEL_CONTRAST = 4.5;
const SOURCES = [...CALENDAR_SOURCES];

function eventFor(source: string, index: number, endsOn: string) {
  return {
    id: `00000000-0000-0000-0000-0000000001${String(index).padStart(2, "0")}`,
    listing_id: "00000000-0000-0000-0000-0000000002aa",
    listing_name: "Room 1",
    property_id: "00000000-0000-0000-0000-0000000000d1",
    property_name: "Lakeview House",
    starts_on: "2026-06-05",
    ends_on: endsOn,
    source,
    source_event_id: `mock-${index}`,
    summary: source === "lease" ? "Jordan Lee" : null,
    host_notes: null,
    attachment_count: 0,
    updated_at: "2026-06-01T00:00:00Z",
  };
}

async function stubCalendar(page: Page, endsOn: string): Promise<void> {
  await stubWorkspaceShell(page, "owner");
  await page.route("**/api/properties", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  await page.route("**/api/listings?**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [], total: 0, has_more: false }) }),
  );
  await page.route("**/api/calendar/events**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SOURCES.map((source, i) => eventFor(source, i, endsOn))) }),
  );
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`Calendar narrow-bar cue, ${theme} theme (mocked, no backend)`, () => {
    test.beforeEach(async ({ page }) => {
      await stubUnmatchedApi(page, { answer: "empty" });
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.addInitScript((value) => window.localStorage.setItem("v1_theme", value), theme);
      await plantAuth(page);
    });

    test("a one-night timeline bar shows only its source's initial, and passes 4.5:1", async ({ page }) => {
      await stubCalendar(page, "2026-06-06");
      await page.goto("/calendar?from=2026-06-01&to=2026-07-01&view=timeline");
      await expect(page.getByTestId("calendar-event-bar")).toHaveCount(SOURCES.length);
      for (const source of SOURCES) {
        const bar = page.locator(`[data-testid="calendar-event-bar"][data-source="${source}"]`);
        const initial = bar.getByTestId("calendar-source-initial");
        await expect(initial).toBeVisible();
        await expect(initial).toHaveText(getSourceInitial(source));
        await expect(bar.getByTestId("calendar-source-text")).toBeHidden();
        expect((await drawnContrast(initial)).ratio, source).toBeGreaterThanOrEqual(MIN_LABEL_CONTRAST);
      }
    });

    test("a three-night timeline bar shows its text, not the initial", async ({ page }) => {
      await stubCalendar(page, "2026-06-08");
      await page.goto("/calendar?from=2026-06-01&to=2026-07-01&view=timeline");
      await expect(page.getByTestId("calendar-event-bar")).toHaveCount(SOURCES.length);
      for (const source of SOURCES) {
        const bar = page.locator(`[data-testid="calendar-event-bar"][data-source="${source}"]`);
        await expect(bar.getByTestId("calendar-source-text")).toBeVisible();
        await expect(bar.getByTestId("calendar-source-initial")).toBeHidden();
      }
    });

    test("a one-night month pill keeps its text at the narrowest width the grid is drawn (768px), where it has room", async ({ page }) => {
      await page.setViewportSize({ width: 768, height: 900 });
      await stubCalendar(page, "2026-06-06");
      await page.goto("/calendar?from=2026-06-01");
      const pill = page.locator('[data-testid="calendar-month-event-pill"][data-source="airbnb"]');
      await expect(pill.getByTestId("calendar-source-text")).toBeVisible();
      await expect(pill.getByTestId("calendar-source-initial")).toBeHidden();
    });
  });
}
