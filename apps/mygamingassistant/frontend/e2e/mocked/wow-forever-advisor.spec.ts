/**
 * WoW Forever "What should I be doing?" (/wow-forever/advisor) — E2E, network-stubbed with a made-up character.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-advisor
 */
import type { Page, Route } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { MIN_TOUCH_TARGET } from "@platform/ui/test-support/constants/minTouchTarget";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";

const MOONCLOTH = 14342;
const FELCLOTH = 14256;

const CHARACTER = {
  slug: "testy-tester", name: "Testy", surname: "Tester", level: 60, race: "Gnome", class_id: 9, class_name: "Warlock",
  gender: "Female", faction: "alliance", guild: null, guild_slug: null, ruleset: "PvP", equipped_item_level: 28,
  last_login: new Date(Date.now() - 3 * 3_600_000).toISOString(), has_render: false,
  items: [
    {
      slot: "HEAD", item_id: 3556, name: "Dread Mage Hat", quality: "uncommon", item_level: 30,
      inventory_type: "HEAD", inventory_type_name: "Head", subclass_name: "Cloth", binding: "Binds when equipped",
      armor: "35 Armor", weapon: null, stats: [], enchantments: [], spells: [], set_name: null, requirements: [],
      durability: null, durability_low: false, description: null, permanently_enchanted: false, item_set: null,
    },
    {
      slot: "WRIST", item_id: 1351, name: "Fingerbone Bracers", quality: "uncommon", item_level: 28,
      inventory_type: "WRIST", inventory_type_name: "Wrist", subclass_name: "Cloth", binding: "Binds when equipped",
      armor: "18 Armor", weapon: null, stats: [], enchantments: [], spells: [], set_name: null, requirements: [],
      durability: null, durability_low: false, description: null, permanently_enchanted: false, item_set: null,
    },
  ],
  stats: null, talents: null, reputations: [], pvp: null, collections: { mounts: [], pets: [] }, dungeons: null,
  professions: {
    primaries: [{ id: 197, name: "Tailoring", skill: 300, max_skill: 300, recipes: [{ id: 10487, name: "Mooncloth" }] }],
    secondaries: [{ id: 129, name: "First Aid", skill: 53, max_skill: 150, recipes: [] }],
  },
};

const PRICES = {
  region: "us", server: "pvp", faction: "alliance",
  source_updated_at: new Date().toISOString(), fetched_at: new Date().toISOString(),
  columns: ["item_id", "market_value", "min_buyout", "quantity", "listings", "name"],
  items: [
    [MOONCLOTH, 443_500, 443_500, 80, 40, "Mooncloth"],
    [FELCLOTH, 4_200, 4_200, 400, 40, "Felcloth"],
  ],
};

/** The shape Syndicator writes: two Mooncloth in the bank. */
const SYNDICATOR = `SYNDICATOR_DATA = {
["Characters"] = { ["Testy Tester-Realm"] = {
["details"] = { ["character"] = "Testy Tester" },
["bags"] = {}, ["bankTabs"] = { { ["slots"] = { { ["itemID"] = ${MOONCLOTH}, ["itemCount"] = 2 } } } },
} },
}
`;

function json(route: Route, body: unknown) {
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
}

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
  await page.route(/\/wow\/prices(\?|$)/, (route) => json(route, PRICES));
  await page.route((url) => url.pathname.endsWith("/wow/characters/testy-tester"), (route) => json(route, CHARACTER));
  await page.route("**/wow/characters/testy-tester/quests/completed", (route) => json(route, { quest_ids: [] }));
  await page.route("**/wow/characters/testy-tester/quests/in-progress", (route) => json(route, { quests: [] }));
});

/** The real way in: look the character up, choose it, then follow the hub's link. */
async function openAdvice(page: Page) {
  await page.goto("/wow-forever/character/testy-tester");
  await page.getByRole("button", { name: /Use for MGA/ }).click();
  await page.goto("/wow-forever");
  await page.getByTestId("advisor-link").click();
  await expect(page).toHaveURL(/\/wow-forever\/advisor$/);
  await expect(page.getByTestId("advisor-freshness")).toBeVisible({ timeout: 45_000 });
}

test("asks for a character first", async ({ page }) => {
  await page.goto("/wow-forever/advisor");
  await expect(page.getByRole("link", { name: "Find my character" })).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
});

test("ranks what the character isn't doing, and an uploaded bank shows in the evidence", async ({ page }) => {
  await openAdvice(page);
  const cooldown = page.locator('[data-testid="advice-flag"][data-kind="cooldown"]').filter({ hasText: "Make Mooncloth and sell it" });
  await expect(cooldown).toContainText("profit each time");
  await expect(page.locator('[data-testid="advice-flag"][data-kind="quest-gear"]').first()).toBeVisible();
  await expect(page.locator('[data-testid="advice-flag"][data-kind="recipe"]').first()).toBeVisible();
  await expect(page.getByTestId("advisor-freshness")).toContainText(/Auction/i);

  // The enchant ranks among the gear gains, so it can sit behind "Show more".
  const power = page.getByRole("region", { name: /^Get stronger/ });
  await power.getByRole("button", { name: /^Show \d+ more$/ }).click();
  await expect(power.locator('[data-kind="enchant"]').first()).toBeVisible();

  // A long group opens with its best few.
  const quests = page.getByRole("region", { name: /^Quests for better gear/ });
  await expect(quests.getByTestId("advice-flag")).toHaveCount(5);
  await quests.getByRole("button", { name: /^Show \d+ more$/ }).click();
  await expect(quests).toContainText(/\d+ raid quests also reward upgrades/);

  await page.locator('input[type="file"]').setInputFiles({ name: "Syndicator.lua", mimeType: "text/plain", buffer: Buffer.from(SYNDICATOR) });
  await cooldown.getByText("What this is based on").click();
  await expect(cooldown).toContainText("You have 2 Mooncloth.");
  await expect(cooldown).toContainText("You have 0 Felcloth.");

  // Kept on this device.
  await page.reload();
  await expect(cooldown).toContainText("Make Mooncloth", { timeout: 45_000 });
  await expect(page.getByRole("button", { name: "Forget my files" })).toBeVisible();
});

test("says in plain words why a file that isn't the game's can't be used", async ({ page }) => {
  await openAdvice(page);
  const files = page.locator('input[type="file"]');
  const upload = page.locator("#advisor-upload");
  await files.setInputFiles({ name: "Syndicator.lua", mimeType: "text/plain", buffer: Buffer.from(SYNDICATOR.slice(0, 120)) });
  await expect(upload.getByText("That isn't a complete saved file from the game. It may be cut off: copy it again.", { exact: true })).toBeVisible();
  await files.setInputFiles({ name: "Syndicator.lua", mimeType: "text/plain", buffer: Buffer.alloc(0) });
  await expect(upload.getByText("That file is empty.", { exact: true })).toBeVisible();
  await files.setInputFiles({ name: "Syndicator.lua", mimeType: "text/plain", buffer: Buffer.from([0x41, 0x20, 0x3d, 0x00, 0x01]) });
  await expect(upload.getByText("That file isn't text, so it isn't one of the game's saved files.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Forget my files" })).toHaveCount(0);
});

test("a quest card says what you get, what it replaces and the next step, without opening anything", async ({ page }) => {
  await openAdvice(page);
  const card = page.locator('[data-testid="advice-flag"][data-kind="quest-gear"]').first();
  await expect(card.getByTestId("advice-gets").getByTestId("item-stats")).toBeVisible();
  await expect(card.getByTestId("advice-gets").locator('[data-testid^="game-icon"]').first()).toBeVisible();
  await expect(card.getByTestId("advice-replaces")).toContainText("Replaces:");
  await expect(card.getByTestId("advice-steps").getByRole("listitem").first()).toBeVisible();
  await expect(card.getByTestId("advice-unconfirmed")).toContainText("Classic");
  await expect(card.locator("details[open]")).toHaveCount(0);
});

test("a class quest card has an icon on its header and on the quest's name", async ({ page }) => {
  // The newest route wins over the stubs above.
  await page.route("**/wow/characters/testy-tester/quests/in-progress", (route) => json(route, { quests: [{ id: 7631, name: "Dreadsteed of Xoroth" }] }));
  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.route("**/api/wow/icons/**", (route) => route.fulfill({ status: 200, contentType: "image/png", body: pixel }));
  await openAdvice(page);
  const card = page.getByTestId("advice-flag").filter({ has: page.getByRole("heading", { name: 'Finish "Dreadsteed of Xoroth"' }) });
  // It has no gear gain to rank by, so quest rewards can push it past the cards shown at first.
  await page.getByRole("region", { name: /^Quests for better gear/ }).getByRole("button", { name: /^Show \d+ more$/ }).click();
  const mountIcon = /\/132238\.webp$/;
  await expect(card.locator("img").first()).toHaveAttribute("src", mountIcon);
  await expect(card.getByTestId("advice-steps").getByRole("link", { name: "Dreadsteed of Xoroth" }).first().locator("img")).toHaveAttribute("src", mountIcon);
  await expect(card.getByTestId("game-icon-placeholder")).toHaveCount(0);
});

test("fits a phone with tap-sized controls", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openAdvice(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const summary = await page.getByTestId("advice-flag").first().locator("summary").boundingBox();
  expect(summary?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
});
