/**
 * WoW Forever hub: the data-build line, "What's new on this site", and the
 * update dots on hub tiles and left-nav items.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-whats-new
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { readFileSync } from "node:fs";
import type { DataRefreshRecord } from "@mygamingassistant/api-client/wow/types/whatsNew/dataRefreshRecord";
import { WHATS_NEW_ENTRIES } from "./fixtures/wowForeverDataCounts";

const DATA_REFRESH = JSON.parse(
  readFileSync(new URL("../../../api-client/src/wow/data/dataRefresh.json", import.meta.url), "utf-8"),
) as DataRefreshRecord;
/** The number after the last dot: "1.60.1.71427" is build 71427. */
const buildNumber = (build: string) => Number(build.split(".")[3]);
const VISITS_KEY = "mga.wowForever.pageVisits.v1";

/** A returning player who first came before every What's-new entry and hasn't opened a page since. Set once per test, not per navigation. */
async function seedOldVisit(page: Page) {
  await page.addInitScript((key) => {
    if (window.sessionStorage.getItem("e2e-seeded")) return;
    window.sessionStorage.setItem("e2e-seeded", "1");
    window.localStorage.setItem(key, JSON.stringify({ baseline: [], pages: {} }));
  }, VISITS_KEY);
}

function tile(page: Page, title: string) {
  return page.locator("main .grid").getByRole("link", { name: new RegExp(`^${title}`) });
}

// Any API call this spec does not stub (icons, prices, server status, ...) answers 404,
// so nothing reaches a backend through the dev server.
test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
});

test("the hub shows the data build and the latest changes", async ({ page }) => {
  await page.goto("/wow-forever");
  await expect(page.getByTestId("wow-data-refresh")).toHaveText(
    /^Game data: patch \d+\.\d+\.\d+ \(build \d+\) · updated [A-Z][a-z]{2} \d{1,2}, \d{4}$/,
  );
  // Whether a newer build exists changes with every refresh, so read it from the same record the page does;
  // the sentence itself is pinned to a fixed record in wowDataFreshness.test.tsx.
  const behind = page.getByTestId("wow-data-freshness-behind");
  if (buildNumber(DATA_REFRESH.newestKnownBuild) > buildNumber(DATA_REFRESH.clientBuild)) {
    await expect(behind).toContainText(/A newer Forever build is out: patch \d+\.\d+\.\d+ \(build \d+\), [A-Z][a-z]{2} \d{1,2}, \d{4}\./);
  } else {
    await expect(behind).toHaveCount(0);
  }
  await expect(page.getByTestId("wow-data-freshness-itemCheck")).toContainText("were checked against Blizzard's Game Data API (build 1.60.1.");
  const whatsNew = page.getByRole("region", { name: "What’s new on this site" });
  await expect(whatsNew.getByRole("listitem")).toHaveCount(5);
  await whatsNew.getByRole("button", { name: /^Show all/ }).click();
  await expect(whatsNew.getByRole("listitem")).toHaveCount(WHATS_NEW_ENTRIES);
  await whatsNew.getByRole("link", { name: /One Macros page/ }).click();
  await expect(page).toHaveURL(/\/wow-forever\/macros$/);
});

test("a first-ever visit shows no update dots", async ({ page }) => {
  await page.goto("/wow-forever");
  await expect(page.getByRole("region", { name: "What’s new on this site" })).toBeVisible();
  await expect(page.getByTestId("update-dot")).toHaveCount(0);
  await expect(page.getByTestId("nav-item-dot")).toHaveCount(0);
});

test("a page's dot shows until the player visits it", async ({ page }) => {
  await seedOldVisit(page);
  await page.goto("/wow-forever");
  const sidebar = page.locator("#main-sidebar");

  await expect(tile(page, "Best gear").getByTestId("update-dot")).toBeVisible();
  const gearNav = sidebar.getByRole("link", { name: "Best gear (new since your last visit)" });
  await expect(gearNav.getByTestId("nav-item-dot")).toBeVisible();
  // The hub itself is being visited, so its own dot is already gone.
  await expect(sidebar.getByRole("link", { name: "Overview", exact: true })).toBeVisible();

  await tile(page, "Best gear").click();
  await expect(page).toHaveURL(/\/wow-forever\/gear/);
  await expect(sidebar.getByRole("link", { name: "Best gear", exact: true })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Best gear", exact: true }).getByTestId("nav-item-dot")).toHaveCount(0);

  await sidebar.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(page).toHaveURL(/\/wow-forever$/);
  await expect(tile(page, "Best gear").getByTestId("update-dot")).toHaveCount(0);
  // Pages not visited keep theirs.
  await expect(tile(page, "Professions").getByTestId("update-dot")).toBeVisible();

  // And it stays cleared after a reload.
  await page.reload();
  await expect(tile(page, "Best gear")).toBeVisible();
  await expect(tile(page, "Best gear").getByTestId("update-dot")).toHaveCount(0);
});

test("375px: the hub fits the screen and the bottom nav carries the dots", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await seedOldVisit(page);
  await page.goto("/wow-forever");
  await expect(page.getByRole("region", { name: "What’s new on this site" })).toBeVisible();
  await expect(tile(page, "Best gear").getByTestId("update-dot")).toBeVisible();
  const bottomNav = page.getByRole("navigation", { name: "Mobile navigation" });
  await expect(bottomNav.getByRole("link", { name: "Best gear (new since your last visit)" })).toBeVisible();
  const overflow = await page.evaluate(() => {
    const main = document.querySelector("main");
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      main: main ? main.scrollWidth - main.clientWidth : 0,
    };
  });
  expect(overflow.doc).toBeLessThanOrEqual(0);
  expect(overflow.main).toBeLessThanOrEqual(0);
});
