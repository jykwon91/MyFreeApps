/**
 * WoW Forever Herbalism guide (`/wow-forever/professions?p=herbalism`) — static, frontend-only.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-herbalism
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";

// Any API call this spec does not stub (icons, prices, server status, ...) answers 404,
// so nothing reaches a backend through the dev server.
test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
});

test("picks Herbalism from the Gathering group and walks a skill from 1 to the Journeyman cap", async ({ page }) => {
  await page.goto("/wow-forever/professions");
  await page.getByRole("radio", { name: "Herbalism" }).click();
  await expect(page).toHaveURL(/\?p=herbalism$/);
  await expect(page.getByRole("heading", { name: "What can I pick right now?" })).toBeVisible();

  const now = page.getByTestId("gather-now");
  await expect(now.getByText("Peacebloom")).toBeVisible();
  await expect(now).toContainText("Next unlock: Earthroot at 15");
  await expect(page.getByRole("list", { name: "Where to go" }).getByRole("link", { name: /Directions/ }).first()).toBeVisible();
  await expect(page.getByText("/cast Find Herbs")).toBeVisible();

  const skill = page.getByRole("spinbutton", { name: "Your skill" });
  await skill.fill("75");
  const banner = page.getByTestId("capped-banner");
  await expect(banner).toContainText("You're capped at 75.");
  await expect(banner).toContainText("Train Journeyman at Tannysa");

  await page.reload();
  await expect(page.getByRole("spinbutton", { name: "Your skill" })).toHaveValue("75");
});

test("Horde at a high skill gets Golden Sansam, Horde trainers, the Artisan warning and no sideways scroll on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/wow-forever/professions?p=herbalism&skill=150");
  await page.getByRole("radio", { name: "Horde" }).click();
  await expect(page.getByTestId("capped-banner")).toContainText("Train Expert at Jandi");

  await page.goto("/wow-forever/professions?p=herbalism&skill=260");
  await expect(page.getByTestId("gather-now")).toContainText("Golden Sansam");
  await expect(page.getByText("Learn Artisan before Tanaris or Searing Gorge")).toBeVisible();
  await page.getByText("Every herb and its skill").click();
  await expect(page.getByTestId("node-table")).toContainText("Black Lotus");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the route is a card per skill band: your band is marked and lists its zones, on a phone too", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/wow-forever/professions?p=herbalism&skill=150");
  const route = page.locator("#route");

  const current = route.locator('[aria-current="step"]');
  await expect(current).toContainText("Skill 115–170");
  await expect(current).toContainText("You are here");
  await expect(current).toContainText("Liferootat 150");
  await expect(current.getByRole("list", { name: "Best zones for skill 115–170" }).getByRole("link", { name: /Directions/ }).first()).toBeVisible();
  // Every herb names the skill it takes, and the zones listed are ones where most spawns are within reach.
  const zones = current.getByRole("list", { name: "Best zones for skill 115–170" });
  await expect(zones).toContainText("Liferoot (150)");
  await expect(zones).not.toContainText("Stranglethorn Vale");

  const first = route.getByRole("button", { name: "Show zones for skill 1–70" });
  await expect(first).toHaveAttribute("aria-expanded", "false");
  await first.click();
  await expect(route.getByRole("list", { name: "Best zones for skill 1–70" })).toBeVisible();
  await expect(route.getByText("Learn Journeyman Herbalism")).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a zone names the herbs your skill is too low for and how many of its spawns are out of reach", async ({ page }) => {
  await page.goto("/wow-forever/professions?p=herbalism");
  await page.getByRole("spinbutton", { name: "Your skill" }).fill("120");
  const zones = page.locator("#route").locator('[aria-current="step"]').getByRole("list", { name: "Best zones for skill 115–170" });
  await expect(zones).toContainText("Kingsblood (needs 125)");
  await expect(zones.getByTestId("zone-harder").first()).toContainText(/\d+ of \d+ spawns here need more skill than 120\./);
});
