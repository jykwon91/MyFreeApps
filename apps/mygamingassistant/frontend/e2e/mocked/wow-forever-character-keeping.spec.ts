/**
 * Stopping the use of a character and forgetting a looked-up name — E2E, network-stubbed.
 *
 *   - "Stop using" keeps the saved faction, class and level (the map still shows them) and frees the pages from the character
 *   - "Forget" (offered once the character is not in use) takes the name off "Looked up before" and leaves its page for the bare
 *     lookup, replacing it in history
 *   - Both are on the page of a name Blizzard no longer has
 *
 * Stubbed: `/wow/characters/<slug>`. Run: npx playwright test --config=playwright.layout.config.ts wow-forever-character-keeping
 */
import type { Route } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { stubEmptyPrices } from "./fixtures/emptyPrices";

const SHEET_PATTERN = (url: URL) => /\/wow\/characters\/[^/]+$/.test(url.pathname);
const PLAYER = { faction: "H", classId: "mage", zoneId: null, level: 22, position: null, characterSlug: "test-character" };

function character() {
  return {
    slug: "test-character", name: "Test", surname: "Character", level: 59, race: "Gnome", class_id: 9, class_name: "Warlock",
    gender: "Female", faction: "alliance", guild: null, guild_slug: null, ruleset: "PvP", equipped_item_level: 50,
    last_login: new Date().toISOString(), has_render: false, items: [], stats: null, talents: null,
    professions: { primaries: [], secondaries: [] }, reputations: [], pvp: null,
    collections: { mounts: [], pets: [] }, dungeons: { runs: 0, dungeons: [] },
  };
}

const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
  await stubEmptyPrices(page);
  await page.addInitScript((player) => {
    // Only on the first load, so a reload shows what the page saved.
    if (!window.localStorage.getItem("mga.wowForever.worldMap.player.v1")) {
      window.localStorage.setItem("mga.wowForever.worldMap.player.v1", JSON.stringify(player));
      window.localStorage.setItem("mga.wowForever.character.v1", JSON.stringify(["test-character", "ada-vale"]));
    }
  }, PLAYER);
});

test("stop using keeps the saved level on the map, which then stops following the character", async ({ page }) => {
  await page.route(SHEET_PATTERN, (route) => json(route, character()));
  await page.goto("/wow-forever/character/test-character");
  // Following the character, the saved 22 became its level, 59, as the sheet loaded.
  await expect.poll(() => page.evaluate(() => JSON.parse(window.localStorage.getItem("mga.wowForever.worldMap.player.v1") ?? "{}").level)).toBe(59);
  await page.getByRole("button", { name: "Stop using Test Character" }).click();
  await expect(page.getByRole("button", { name: "Stop using Test Character" })).toHaveCount(0);

  // The character levels up, and the map no longer follows.
  await page.unroute(SHEET_PATTERN);
  await page.route(SHEET_PATTERN, (route) => json(route, { ...character(), level: 60 }));
  await page.goto("/wow-forever/map");
  await expect(page.locator("#wm-level")).toHaveValue("59");
  await page.reload();
  await expect(page.locator("#wm-level")).toHaveValue("59");
  await expect(page.getByRole("button", { name: "Use Test Character's" })).toHaveCount(0);
});

test("forget is offered once the character is no longer in use, takes the name off the list, and stays gone on Back", async ({ page }) => {
  await page.route(SHEET_PATTERN, (route) => json(route, character()));
  await page.goto("/wow-forever/map");
  await page.goto("/wow-forever/character/test-character");
  // In use: stopped first, never forgotten from under the pages that follow it.
  await expect(page.getByRole("button", { name: "Forget Test Character" })).toHaveCount(0);
  await page.getByRole("button", { name: "Stop using Test Character" }).click();
  await page.getByRole("button", { name: "Forget Test Character" }).click();
  // The bare lookup, not the newest name left (Ada Vale), and this page replaced so Back doesn't return to it.
  await expect(page).toHaveURL(/\/wow-forever\/character$/);
  const looked = page.getByRole("group", { name: "Looked up before" });
  await expect(looked.getByRole("button", { name: "Test Character" })).toHaveCount(0);
  await expect(looked.getByRole("button", { name: "Ada Vale" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/wow-forever\/map/);
  await page.goForward();
  await expect(page).toHaveURL(/\/wow-forever\/character$/);
  await expect(page.getByRole("group", { name: "Looked up before" }).getByRole("button", { name: "Test Character" })).toHaveCount(0);
});

test("a name Blizzard no longer has can be stopped and forgotten", async ({ page }) => {
  await page.route(SHEET_PATTERN, (route) => route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ detail: "character_not_found" }) }));
  await page.goto("/wow-forever/character/test-character");
  await expect(page.getByRole("alert")).toContainText("no character by that name");
  await page.getByRole("button", { name: "Stop using Test Character" }).click();
  await page.getByRole("button", { name: "Forget Test Character" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page).not.toHaveURL(/test-character/);
});
