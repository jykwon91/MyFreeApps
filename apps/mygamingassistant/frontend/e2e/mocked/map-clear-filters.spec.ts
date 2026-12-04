/**
 * The CS2 map page's "Clear filters", offered when the filters leave nothing: it lands on
 * "Both", so the loadout saved for "Both" has to go too, not only the one for the side shown.
 * The map API is mocked; every other call answers 404.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts map-clear-filters
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { GAME_SLUG, MAP_PATH, MIRAGE_LINEUPS, stubMapBoard } from "./fixtures/mapBoard";

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
  await stubMapBoard(page);
});

test("shows every lineup, whatever loadout was saved for either side", async ({ page }) => {
  await page.addInitScript((game) => {
    // Once per tab, so the reload below reads what the page saved.
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    // A Site has no T-side flash, so the T loadout leaves the zone empty.
    localStorage.setItem(`mga.loadout.${game}.side_a`, JSON.stringify(["flash"]));
    localStorage.setItem(`mga.loadout.${game}.any`, JSON.stringify(["smoke"]));
  }, GAME_SLUG);

  await page.goto(`${MAP_PATH}?side=side_a&zone=a-site`);
  await page.getByRole("button", { name: "Clear filters" }).click();

  const rows = page.getByRole("button", { name: /Click to expand storyboard/ });
  await expect(rows).toHaveCount(MIRAGE_LINEUPS.length);
  await expect(page).toHaveURL(new RegExp(`${MAP_PATH}$`));
  await page.reload();
  await expect(rows).toHaveCount(MIRAGE_LINEUPS.length);
});
