/**
 * WoW Forever "Pre-raid BiS plan" — static, frontend-only page.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-pre-bis
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { MIN_TOUCH_TARGET } from "@platform/ui/test-support/constants/minTouchTarget";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
});

async function openPlan(page: Page, query = "") {
  await page.goto(`/wow-forever/pre-bis${query}`);
  await expect(page.getByTestId("pre-bis-summary")).toBeVisible({ timeout: 30_000 });
}

test("reached from the hub and from Best gear's pre-raid list", async ({ page }) => {
  await page.goto("/wow-forever");
  await page.getByRole("link", { name: /^Pre-raid BiS plan/ }).first().click();
  await expect(page).toHaveURL(/\/wow-forever\/pre-bis$/);
  await expect(page.getByRole("heading", { name: "Pre-raid BiS plan", level: 1 })).toBeVisible();

  await page.goto("/wow-forever/gear?view=preraid");
  await page.getByTestId("gear-phase-banner").getByRole("link", { name: /Pre-raid BiS plan/ }).click();
  await expect(page).toHaveURL(/\/wow-forever\/pre-bis/);
});

test("a Warlock's slots, runs, route and enchants; ticking an item counts it and is remembered", async ({ page }) => {
  await openPlan(page);
  const summary = page.getByTestId("pre-bis-summary");
  await expect(summary).toContainText(/^0 \/ \d+ slots done/);
  await expect(summary).toContainText(/Next run: .+/);
  await expect(page.getByTestId("pre-bis-slot").first()).toBeVisible();
  await expect(page.getByTestId("pre-bis-run").first()).toBeVisible();
  await expect(page.getByTestId("pre-bis-leg").first()).toBeVisible();
  await expect(page.getByTestId("pre-bis-enchant").first()).toBeVisible();
  // A quest reward spells out its chain: who gives it, what to do, where to turn it in.
  const quest = page.getByTestId("pre-bis-slot").filter({ hasText: "Quest:" }).first();
  await quest.getByRole("button", { name: "How to get it" }).click();
  const steps = quest.getByTestId("pre-bis-quest-steps").first();
  await expect(steps).toContainText("Get it:");
  await expect(steps).toContainText("Turn in:");
  await expect(page.locator('a[href*="wowhead"]')).toHaveCount(0);

  await page.getByTestId("pre-bis-slot").first().getByRole("checkbox").first().check();
  await expect(summary).toContainText(/^1 \/ \d+ slots done/);
  await page.reload();
  await expect(summary).toContainText(/^1 \/ \d+ slots done/, { timeout: 30_000 });
});

test("a Horde Warrior gets their own plan", async ({ page }) => {
  await openPlan(page, "?class=warrior&spec=fury&faction=H");
  await expect(page.getByTestId("pre-bis-slot").first()).toBeVisible();
  await expect(page.getByText(/Starts in /)).toBeVisible();
});

test("fits a phone with tap-sized ticks", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openPlan(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const tick = await page.getByTestId("pre-bis-slot").first().locator("label").first().boundingBox();
  expect(tick?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
});

test("says where each fact comes from, and never calls a route step certain", async ({ page }) => {
  await openPlan(page);
  const route = page.getByTestId("pre-bis-leg").first();
  await expect(route.getByRole("listitem").first().getByTestId("provenance-badge")).toHaveAttribute("data-provenance", "noSource");
  const run = page.getByTestId("pre-bis-run").first();
  await expect(run.getByTestId("provenance-badge").first()).toBeVisible();
  await expect(page.locator('[data-testid="provenance-badge"][data-provenance="client"]').first()).toBeVisible();
});
