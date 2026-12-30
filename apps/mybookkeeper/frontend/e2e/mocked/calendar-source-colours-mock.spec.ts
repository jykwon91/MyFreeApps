/**
 * No-backend E2E: a booking's label stays readable on its source colour in both themes, and
 * every place that shows a source colour hatches manual (and only manual).
 *
 * Runs under playwright.layout.config.ts with the API fully mocked.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { CALENDAR_SOURCES } from "@mybookkeeper/api-client/types/calendar/calendar-source";
import { plantAuth, stubWorkspaceShell } from "./fixtures/mockSession";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";

/** WCAG 1.4.3 for the 11-12px label drawn on a source's fill. */
const MIN_LABEL_CONTRAST = 4.5;
const SOURCES = [...CALENDAR_SOURCES, "some-new-channel"];

function eventFor(source: string, index: number) {
  return {
    id: `00000000-0000-0000-0000-0000000001${String(index).padStart(2, "0")}`,
    listing_id: `00000000-0000-0000-0000-0000000002${String(index).padStart(2, "0")}`,
    listing_name: `Room ${index + 1}`,
    property_id: "00000000-0000-0000-0000-0000000000d1",
    property_name: "Lakeview House",
    starts_on: "2026-06-05",
    ends_on: "2026-06-12",
    source,
    source_event_id: `mock-${index}`,
    summary: "Reserved",
    host_notes: null,
    attachment_count: 0,
    updated_at: "2026-06-01T00:00:00Z",
  };
}

async function stubCalendar(page: Page): Promise<void> {
  await stubWorkspaceShell(page, "owner");
  await page.route("**/api/properties", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([]) }),
  );
  await page.route("**/api/listings?**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [], total: 0, has_more: false }) }),
  );
  await page.route("**/api/calendar/events**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SOURCES.map(eventFor)) }),
  );
}

/** Contrast of each bar's or pill's text colour against its own fill, read from the rendered page. */
async function labelContrasts(page: Page, testId: string): Promise<Array<{ source: string; ratio: number }>> {
  return page.getByTestId(testId).evaluateAll((elements) => {
    const channel = (value: number) => {
      const v = value / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (rgb: number[]) => 0.2126 * channel(rgb[0]!) + 0.7152 * channel(rgb[1]!) + 0.0722 * channel(rgb[2]!);
    const parse = (css: string) => (css.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    return elements.map((element) => {
      const style = getComputedStyle(element);
      const [a, b] = [luminance(parse(style.color)), luminance(parse(style.backgroundColor))].sort((x, y) => y - x);
      return { source: element.getAttribute("data-source") ?? "", ratio: (a! + 0.05) / (b! + 0.05) };
    });
  });
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`Calendar source colours, ${theme} theme (mocked, no backend)`, () => {
    test.beforeEach(async ({ page }) => {
      await stubUnmatchedApi(page, { answer: "empty" });
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.addInitScript((value) => window.localStorage.setItem("v1_theme", value), theme);
      await plantAuth(page);
      await stubCalendar(page);
    });

    test("every timeline bar's label passes 4.5:1 on its fill", async ({ page }) => {
      await page.goto("/calendar?from=2026-06-01&to=2026-07-01&view=timeline");
      await expect(page.getByTestId("calendar-event-bar")).toHaveCount(SOURCES.length);
      const contrasts = await labelContrasts(page, "calendar-event-bar");
      for (const { source, ratio } of contrasts) expect(ratio, source).toBeGreaterThanOrEqual(MIN_LABEL_CONTRAST);
    });

    test("every month pill's label passes 4.5:1 on its fill, and the legend hatches manual alone", async ({ page }) => {
      await page.goto("/calendar?from=2026-06-01");
      await expect(page.getByTestId("calendar-month-event-pill").first()).toBeVisible();
      const contrasts = await labelContrasts(page, "calendar-month-event-pill");
      expect(contrasts.length).toBeGreaterThan(0);
      for (const { source, ratio } of contrasts) expect(ratio, source).toBeGreaterThanOrEqual(MIN_LABEL_CONTRAST);
      const hatched = await page.getByTestId("calendar-legend").locator('[data-testid="calendar-source-swatch"][data-hatched="true"]').evaluateAll((els) => els.map((el) => el.getAttribute("data-source")));
      expect(hatched).toEqual(["manual"]);
    });
  });
}
