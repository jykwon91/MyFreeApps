/**
 * WoW Forever "Playstyle builds" — static, frontend-only page.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-builds
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";

const WARLOCK_CARDS = 16;

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
});

test("the tankiest Warlock: talents, where to go, and gear by slot", async ({ page }) => {
  await page.goto("/wow-forever");
  await page.getByRole("link", { name: /^Playstyle builds/ }).click();
  await expect(page.getByRole("heading", { name: "Playstyle builds", level: 1 })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Tankiest" })).toHaveAttribute("aria-checked", "true");

  await page.getByLabel("Your level").fill("60");
  await expect(page.getByTestId("talent-plan")).toContainText("31 Demonology");
  await expect(page.getByTestId("place-group").first()).toBeVisible();
  await expect(page.getByTestId("gear-slot-card")).toHaveCount(WARLOCK_CARDS);

  const first = page.getByTestId("gear-item-row").first();
  await expect(first).toContainText("Stamina");
  await first.getByRole("button", { name: "Where to get it", exact: true }).click();
  await expect(first.getByRole("heading", { name: "How to get it" })).toBeVisible();
  await expect(page.locator('a[href*="wowhead"]')).toHaveCount(0);

  await page.getByRole("link", { name: "Open in the talent calculator" }).click();
  await expect(page).toHaveURL(/\/wow-forever\/talents\/warlock\?b=2-/);
  await expect(page.getByText("That build link doesn't work")).toHaveCount(0);
});

test("searching by one stat keeps the stat in the link", async ({ page }) => {
  await page.goto("/wow-forever/builds/stat?lvl=60&stat=shadow_resistance");
  await expect(page.getByLabel("Stat")).toHaveValue("shadow_resistance");
  await expect(page.getByTestId("gear-item-row").first()).toContainText(/resistance/i);
  await expect(page.getByTestId("no-talent-build")).toBeVisible();

  // Changing a gear setting must not drop the picked stat.
  const pvp = page.getByRole("checkbox", { name: /Include PvP gear/ });
  await pvp.click();
  await expect(pvp).toBeChecked();
  await expect(page).toHaveURL(/stat=shadow_resistance/);
  await expect(page.getByLabel("Stat")).toHaveValue("shadow_resistance");

  await page.getByRole("radio", { name: "Drain tank" }).click();
  await expect(page).toHaveURL(/\/wow-forever\/builds\/drain/);
  await expect(page.getByTestId("talent-plan")).toContainText("31 Affliction");
});

test("fits a phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/wow-forever/builds/survive?lvl=35");
  await expect(page.getByTestId("place-group").first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
