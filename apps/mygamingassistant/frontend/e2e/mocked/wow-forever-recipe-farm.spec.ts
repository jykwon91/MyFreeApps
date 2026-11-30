/**
 * "Want to farm the materials instead?" — from an open recipe to a section per
 * material with its best mobs, map directions, the phone layout, back to the
 * recipe, and the loading skeleton.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-recipe-farm
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { MIN_TOUCH_TARGET } from "@platform/ui/test-support/constants/minTouchTarget";

const ROBE = "/wow-forever/recipes/farm?r=tailoring%3A18458";
const MATERIALS = 10;

async function noSideways(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function heightOf(locator: Locator): Promise<number> {
  return (await locator.boundingBox())?.height ?? 0;
}

// No backend in this run: icons answer 404 and show their placeholder, and there are no prices.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/wow/icons/**", (route) => route.fulfill({ status: 404, body: "" }));
  await page.route(
    (url) => url.pathname.endsWith("/wow/prices"),
    (route) => route.fulfill({ status: 503, json: { detail: "no prices" } }),
  );
});

test("an open recipe leads to where its materials drop, and back to the recipe", async ({ page }) => {
  await page.goto("/wow-forever/recipes?q=robe+of+the+void");
  const row = page.getByTestId("recipe-row").filter({ hasText: "Robe of the Void" }).first();
  await row.locator("summary").click();
  await row.getByRole("link", { name: /Want to farm the materials instead\?/ }).click();

  await expect(page).toHaveURL(/\/wow-forever\/recipes\/farm\?r=tailoring%3A18458/);
  await expect(page).toHaveTitle(/Farm Robe of the Void · WoW Forever/);
  await expect(page.getByTestId("farm-material")).toHaveCount(MATERIALS);
  await expect(page.locator('a[href*="wowhead"]')).toHaveCount(0);

  await page.getByRole("link", { name: "Back to the recipe" }).click();
  await expect(page).toHaveURL(/\/wow-forever\/recipes\?q=/);
  await expect(page.getByTestId("recipe-row").first().getByRole("link", { name: /Want to farm/ })).toBeVisible();
});

test("a farmed material ranks its mobs by drop chance, with a map of the best zone", async ({ page }) => {
  await page.goto(ROBE);
  const rune = page.locator("#mat-12662");
  const rows = rune.getByRole("list", { name: "Mobs that drop Demonic Rune" }).getByRole("listitem");
  await expect(rows).toHaveCount(5);
  await rune.getByRole("button", { name: /^Show all \d+$/ }).click();
  const chances = (await rows.allTextContents()).map((text) => Number(/([\d.]+)%/.exec(text)?.[1]));
  expect(chances).toEqual([...chances].sort((a, b) => b - a));
  await expect(rows.first().getByRole("link").first()).toHaveAttribute("href", /\/wow-forever\/map\?/);

  await rune.getByRole("link", { name: /on the World Map/ }).click();
  await expect(page).toHaveURL(/\/wow-forever\/map\?m=\d+/);
});

test("bought and crafted materials say so, and the strip jumps to a section", async ({ page }) => {
  await page.goto(ROBE);
  await expect(page.locator("#mat-14341").getByTestId("farm-verdict")).toContainText("Buy it, no farming needed.");
  const dye = page.locator("#mat-249431");
  await expect(dye.getByTestId("farm-verdict")).toContainText("It's crafted: farm what goes into it.");
  await dye.getByRole("link", { name: /Stranglevine/ }).click();
  await expect(page).toHaveURL(/#mat-249274$/);
  await expect(page.locator("#mat-249274")).toBeInViewport();

  await page.getByRole("navigation", { name: "Materials" }).getByRole("link", { name: /Felcloth/ }).click();
  await expect(page.locator("#mat-14256")).toBeInViewport();
});

test("on a phone the page fits, with touch-sized controls", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(ROBE);
  const rune = page.locator("#mat-12662");
  await expect(rune).toBeVisible();
  for (const summary of await page.getByTestId("farm-others").locator("summary").all()) await summary.click();
  expect(await noSideways(page)).toBeLessThanOrEqual(0);
  const chip = page.getByRole("navigation", { name: "Materials" }).getByRole("link").first();
  expect(await heightOf(chip)).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  expect(await heightOf(rune.getByRole("button", { name: /^Show all \d+$/ }))).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  expect(await heightOf(rune.getByRole("link", { name: /on the World Map/ }))).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
});

for (const viewport of [
  { name: "desktop", width: 1280, height: 900 },
  { name: "phone", width: 375, height: 800 },
]) {
  test(`the skeleton has the player row, the material strip and sections, then the page replaces it (${viewport.name})`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    // Only the fetched data file (no query string), not a module import of it.
    await page.route(/itemCategories[^/?]*\.json$/, async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto(ROBE);
    const skeleton = page.getByTestId("farm-skeleton");
    await expect(skeleton).toBeVisible();
    // Player row, "amounts" line, material strip, then sections.
    const blocks = skeleton.locator(":scope > *");
    await expect(blocks).toHaveCount(6);
    const skeletonStrip = await heightOf(blocks.nth(2));
    release();
    await expect(skeleton).toHaveCount(0);
    await expect(page.getByTestId("farm-material")).toHaveCount(MATERIALS);
    const strip = await heightOf(page.getByRole("navigation", { name: "Materials" }));
    if (viewport.name === "phone") expect(Math.abs(strip - skeletonStrip)).toBeLessThanOrEqual(8);
    expect(await noSideways(page)).toBeLessThanOrEqual(0);
  });
}
