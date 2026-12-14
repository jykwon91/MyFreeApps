/**
 * WoW Forever "Raid preparation" — static, frontend-only page.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-raid-prep
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { MIN_TOUCH_TARGET } from "@platform/ui/test-support/constants/minTouchTarget";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
});

async function open(page: Page, query = "") {
  await page.goto(`/wow-forever/raid-prep${query}`);
  await expect(page.getByTestId("raid-prep-summary")).toBeVisible({ timeout: 30_000 });
}

test("reached from the hub; one raid each for 10, 20 and 40 players", async ({ page }) => {
  await page.goto("/wow-forever");
  await page.getByRole("link", { name: /^Raid preparation/ }).first().click();
  await expect(page).toHaveURL(/\/wow-forever\/raid-prep$/);
  await expect(page.getByRole("heading", { name: "Raid preparation", level: 1 })).toBeVisible();
  const sizes = page.getByRole("group", { name: "Raid size" });
  await expect(sizes.getByRole("button")).toHaveCount(3);
  await expect(sizes.getByRole("button", { name: /10 players.*Barrow Deeps/ })).toHaveAttribute("aria-pressed", "true");
  await sizes.getByRole("button", { name: /20 players.*Hyjal Summit/ }).click();
  await expect(page).toHaveURL(/raid=hyjal_summit/);
  await expect(page.getByTestId("raid-prep-entry")).toContainText("Nordrassil");
  await expect(page.getByTestId("raid-prep-quest")).toHaveCount(0);
});

test("an Affliction warlock's Onyxia list: attunement, gear, resistance, enchants, duties, consumables", async ({ page }) => {
  await open(page, "?raid=onyxia&class=warlock&spec=affliction&faction=A");
  const entry = page.getByTestId("raid-prep-entry");
  await expect(entry.getByTestId("raid-prep-quest")).toHaveCount(16);
  await expect(entry.getByTestId("raid-prep-quest").first()).toContainText("Get it: Helendis Riverhorn");
  await expect(page.getByTestId("raid-prep-missing").first()).toBeVisible();
  await expect(page.getByTestId("raid-prep-resist-item").first()).toContainText("fire", { timeout: 30_000 });
  await expect(page.getByTestId("raid-prep-enchants").getByTestId("pre-bis-enchant").first()).toBeVisible();
  await expect(page.getByTestId("raid-prep-duties")).toContainText("Soulstone");
  await expect(page.getByTestId("raid-prep-supplies")).toContainText("Soul Shard");
  await expect(page.getByTestId("raid-prep-supplies")).toContainText("Greater Fire Protection Potion");
  await expect(page.getByTestId("raid-prep-sources")).toContainText("Molten Core");
  await expect(page.locator('a[href*="wowhead"]')).toHaveCount(0);
});

test("ticks are remembered, the amulet finishes the attunement, and consumables can be reset", async ({ page }) => {
  await open(page, "?raid=onyxia&class=warlock&spec=affliction&faction=H");
  const entry = page.getByTestId("raid-prep-entry");
  await expect(entry.getByTestId("raid-prep-quest")).toHaveCount(15);
  await entry.getByTestId("raid-prep-quest").first().getByRole("checkbox").check();
  await page.getByTestId("raid-prep-duties").getByRole("checkbox").first().check();
  const supplies = page.getByTestId("raid-prep-supplies");
  await supplies.getByRole("checkbox").first().check();

  await page.reload();
  await expect(entry.getByTestId("raid-prep-quest").first().getByRole("checkbox")).toBeChecked({ timeout: 30_000 });
  await expect(page.getByTestId("raid-prep-duties").getByRole("checkbox").first()).toBeChecked();
  await expect(supplies.getByRole("checkbox").first()).toBeChecked();
  await supplies.getByRole("button", { name: "Untick all for the next raid" }).click();
  await expect(supplies.getByRole("checkbox").first()).not.toBeChecked();

  await entry.getByRole("checkbox", { name: "I have the Drakefire Amulet" }).check();
  for (const box of await entry.getByTestId("raid-prep-quest").getByRole("checkbox").all()) await expect(box).toBeChecked();
});

test("fits a phone with tap-sized ticks", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, "?raid=onyxia");
  await expect(page.getByTestId("raid-prep-resist-item").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("raid-prep-supply").first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const tick = await page.getByTestId("raid-prep-duty").first().locator("label").boundingBox();
  expect(tick?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
});

test("a consumable's tier line is our advice and its item check is a separate Game files tag, with no wrap overflow at 375px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, "?raid=onyxia&class=warlock&spec=affliction&faction=A");
  const row = page.getByTestId("raid-prep-supplies").getByTestId("raid-prep-supply").first();
  const badges = row.getByTestId("provenance-badge");
  await expect(badges.nth(0)).toHaveAttribute("data-provenance", "client");
  await expect(badges.nth(1)).toHaveAttribute("data-provenance", "advice");
  await expect(row.getByText(/·/).first()).toContainText("Our advice");
  await badges.nth(0).hover();
  await expect(page.getByTestId("provenance-tooltip")).toContainText("Only the name was checked");
  const box = await row.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 375).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
