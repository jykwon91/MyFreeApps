/**
 * WoW Forever — "do I have it?" comes from the worn gear and the saved bags, not from ticking. Network-stubbed.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-owned-items
 */
import type { Page, Route } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { MIN_TOUCH_TARGET } from "@platform/ui/test-support/constants/minTouchTarget";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";

const SOUL_SHARD = 6265;
const MAJOR_HEALING = 13446;

const CHARACTER = {
  slug: "testy-tester", name: "Testy", surname: "Tester", level: 60, race: "Gnome", class_id: 9, class_name: "Warlock",
  gender: "Female", faction: "alliance", guild: null, guild_slug: null, ruleset: "PvP", equipped_item_level: 28,
  last_login: new Date(Date.now() - 3 * 3_600_000).toISOString(), has_render: false, items: [],
  stats: null, talents: null, reputations: [], pvp: null, collections: { mounts: [], pets: [] }, dungeons: null,
  professions: { primaries: [], secondaries: [] },
};

/** Made-up Syndicator file: 20 Soul Shards in the bags, one potion still in the mail. */
function syndicator(itemId: number, count: number, mail = 0): string {
  return `SYNDICATOR_DATA = { ["Characters"] = { ["Testy Tester-Realm"] = {
["details"] = { ["character"] = "Testy Tester" },
["bags"] = { { { ["itemID"] = ${itemId}, ["itemCount"] = ${count} } } },
["mail"] = { { ["itemID"] = ${MAJOR_HEALING}, ["itemCount"] = ${mail} } },
} } }`;
}

function json(route: Route, body: unknown) {
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
}

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
  await page.route((url) => url.pathname.endsWith("/wow/characters/testy-tester"), (route) => json(route, CHARACTER));
  await page.route("**/wow/characters/testy-tester/quests/completed", (route) => json(route, { quest_ids: [] }));
  await page.route("**/wow/characters/testy-tester/quests/in-progress", (route) => json(route, { quests: [] }));
});

async function chooseCharacter(page: Page) {
  await page.goto("/wow-forever/character/testy-tester");
  await page.getByRole("button", { name: /Use for MGA/ }).click();
}

async function openRaidPrep(page: Page) {
  await page.goto("/wow-forever/raid-prep?raid=onyxia&class=warlock&spec=affliction&faction=A");
  await expect(page.getByTestId("raid-prep-summary")).toBeVisible({ timeout: 30_000 });
}

test("with no character it asks for one, and never ticks anything", async ({ page }) => {
  await openRaidPrep(page);
  await expect(page.getByTestId("owned-notice")).toContainText("Choose your character");
  await expect(page.getByTestId("raid-prep-supply-held")).toHaveCount(0);
});

test("with a character but no bags it prompts to add them, and ticks nothing by guess", async ({ page }) => {
  await chooseCharacter(page);
  await openRaidPrep(page);
  await expect(page.getByTestId("owned-notice")).toContainText("Add your bags and bank");
  await expect(page.getByTestId("owned-bags-file")).toBeAttached();
  await expect(page.getByTestId("raid-prep-supply-held")).toHaveCount(0);
});

test("adding the bags ticks the supplies carried, counts them, keeps them across a reload and a manual tick stays distinct", async ({ page }) => {
  await chooseCharacter(page);
  await openRaidPrep(page);
  await page.getByTestId("owned-bags-file").setInputFiles({
    name: "Syndicator.lua",
    mimeType: "text/plain",
    buffer: Buffer.from(syndicator(SOUL_SHARD, 20, 1)),
  });
  const shard = page.getByTestId("raid-prep-supply").filter({ hasText: "Soul Shard" }).first();
  await expect(shard.getByTestId("raid-prep-supply-held")).toContainText("You have 20 in your bags");
  await expect(shard.getByRole("checkbox")).toBeChecked();
  await expect(shard.getByRole("checkbox")).toBeEnabled();
  const potion = page.getByTestId("raid-prep-supply").filter({ has: page.locator(`a[href$="/${MAJOR_HEALING}"]`) }).first();
  await expect(potion.getByTestId("raid-prep-supply-held")).toContainText("None in your bags · 1 in the mail, not collected");
  await expect(potion.getByRole("checkbox")).not.toBeChecked();
  await expect(page.getByTestId("owned-notice")).toContainText("Bags and bank last read");

  // The bags' tick can be overridden, and "Untick all" clears it too.
  await shard.getByRole("checkbox").uncheck();
  await expect(shard.getByRole("checkbox")).not.toBeChecked();
  await shard.getByRole("checkbox").check();
  await expect(shard.getByRole("checkbox")).toBeChecked();

  // The player's own tick on one that isn't carried is marked as theirs.
  await potion.getByRole("checkbox").check();
  await expect(potion).toContainText("Ticked by you.");

  // Kept on this device: no second upload after a reload.
  await page.reload();
  await expect(shard.getByTestId("raid-prep-supply-held")).toContainText("You have 20 in your bags", { timeout: 30_000 });
  await expect(page.getByTestId("owned-notice")).toContainText("Update from Syndicator.lua");
  await page.getByTestId("raid-prep-supplies").getByRole("button", { name: "Untick all for the next raid" }).click();
  await expect(shard.getByRole("checkbox")).not.toBeChecked();
  await expect(potion.getByRole("checkbox")).not.toBeChecked();
});

test("the pre-raid plan marks a carried pick and the rest as not had", async ({ page }) => {
  await chooseCharacter(page);
  await page.goto("/wow-forever/pre-bis");
  await expect(page.getByTestId("pre-bis-summary")).toBeVisible({ timeout: 30_000 });
  const first = page.getByTestId("pre-bis-slot").first();
  const href = await first.locator('a[href*="/items/"]').first().getAttribute("href");
  const pickId = Number(href?.match(/(\d+)$/)?.[1]);
  expect(pickId).toBeGreaterThan(0);
  await page.getByTestId("owned-bags-file").setInputFiles({
    name: "Syndicator.lua",
    mimeType: "text/plain",
    buffer: Buffer.from(syndicator(pickId, 1)),
  });
  const slot = page.getByTestId("pre-bis-slot").filter({ has: page.locator(`a[href$="/${pickId}"]`) }).first();
  await expect(slot.locator("label")).toContainText("In bags or bank");
  await expect(slot.getByRole("checkbox")).toBeChecked();
  await expect(slot.getByRole("checkbox")).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByTestId("pre-bis-summary")).toContainText(/^1 \/ \d+ slots done/);
  await expect(page.getByTestId("pre-bis-slot").nth(1).locator("label").first()).toContainText("Don't have it");
});

test("the notice and ticks fit a phone with tap-sized targets", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await chooseCharacter(page);
  await openRaidPrep(page);
  await expect(page.getByTestId("owned-notice")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const button = await page.getByTestId("owned-notice").locator("label").boundingBox();
  expect(button?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
});

