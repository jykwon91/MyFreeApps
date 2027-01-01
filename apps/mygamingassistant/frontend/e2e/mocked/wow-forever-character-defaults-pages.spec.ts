/**
 * Best gear, the food picker and Downrank start from the selected character — E2E, network-stubbed.
 *
 *   - Food picker: level 59 and Cooking 150 come from the character (saved player: level 40);
 *     a typed level sticks over a reload until "Use <name>'s"
 *   - Downrank: the level follows the character, a typed one sticks until the reset
 *
 * Stubbed: `/wow/characters/<slug>`.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-character-defaults-pages
 */
import type { Route } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { stubEmptyPrices } from "./fixtures/emptyPrices";

const SHEET_PATTERN = (url: URL) => /\/wow\/characters\/[^/]+$/.test(url.pathname);
const SAVED_PLAYER = { faction: "A", classId: "warlock", zoneId: null, level: 40, position: null, characterSlug: "test-character" };
const RESET = { name: "Use Test Character's" };

function character() {
  return {
    slug: "test-character", name: "Test", surname: "Character", level: 59, race: "Gnome", class_id: 9, class_name: "Warlock",
    gender: "Female", faction: "alliance", guild: null, guild_slug: null, ruleset: "PvP", equipped_item_level: 50,
    last_login: new Date().toISOString(), has_render: false, items: [], stats: null, talents: null,
    professions: {
      primaries: [{ id: 197, name: "Tailoring", skill: 254, max_skill: 300, recipes: [] }],
      secondaries: [{ id: 185, name: "Cooking", skill: 150, max_skill: 225, recipes: [] }],
    },
  };
}

function json(route: Route, body: unknown) {
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
}

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
  await stubEmptyPrices(page);
  await page.route(SHEET_PATTERN, (route) => json(route, character()));
  await page.addInitScript((player) => {
    if (!window.localStorage.getItem("mga.wowForever.worldMap.player.v1")) {
      window.localStorage.setItem("mga.wowForever.worldMap.player.v1", JSON.stringify(player));
    }
  }, SAVED_PLAYER);
});

test("the food picker starts from the character's level and Cooking skill; a typed level sticks until the reset", async ({ page }) => {
  await page.goto("/wow-forever/food");
  const level = page.getByLabel("Level", { exact: true });
  await expect(level).toHaveValue("59");
  await expect(page.getByLabel("Cooking skill (optional)")).toHaveValue("150");
  await expect(page.getByRole("button", RESET)).toHaveCount(0);

  await level.fill("30");
  await page.reload();
  await expect(level).toHaveValue("30");
  await expect(page.getByLabel("Cooking skill (optional)")).toHaveValue("150");

  await page.getByRole("button", RESET).click();
  await expect(level).toHaveValue("59");
  await expect(page.getByRole("button", RESET)).toHaveCount(0);
});

test("downrank starts from the character's level; a typed one sticks until the reset", async ({ page }) => {
  await page.goto("/wow-forever/downrank");
  const level = page.getByLabel("Your level");
  await expect(level).toHaveValue("59");

  await level.fill("30");
  await page.reload();
  await expect(level).toHaveValue("30");

  await page.getByRole("button", RESET).click();
  await expect(level).toHaveValue("59");
});
