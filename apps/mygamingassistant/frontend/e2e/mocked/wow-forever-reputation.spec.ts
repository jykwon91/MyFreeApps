/**
 * WoW Forever reputation rewards — the list for the player's class, side and professions
 * (the other side's rewards hidden), each reward's tag, standing, vendor and directions,
 * how to earn a faction, the Show / Faction filters kept in the URL, the professions
 * remembered across a reload, the phone layout and the loading skeleton.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-reputation
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { MIN_TOUCH_TARGET } from "@platform/ui/test-support/constants/minTouchTarget";
import { REPUTATION_PROFESSIONS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";

const REPUTATION = "/wow-forever/reputation";
const PLAYER_KEY = "mga.wowForever.worldMap.player.v1";

function setPlayer(page: Page, faction: "A" | "H", classId: string) {
  return page.addInitScript(
    ([key, value]) => {
      if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, value);
    },
    [PLAYER_KEY, JSON.stringify({ faction, classId, zoneId: null, level: null, position: null })] as const,
  );
}

function reward(page: Page, name: string) {
  return page.getByTestId("reputation-reward").filter({ hasText: name });
}

function factionCard(page: Page, name: string) {
  return page.getByTestId("reputation-faction").filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });
}

async function noSideways(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

// Any API call this spec does not stub (icons, prices, server status, ...) answers 404,
// so nothing reaches a backend through the dev server.
test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
});

test("an Alliance warlock sees tailoring, enchanting, warlock and anyone rewards, never the Horde's", async ({ page }) => {
  await setPlayer(page, "A", "warlock");
  await page.goto(REPUTATION);
  await expect(page.getByRole("heading", { level: 1, name: "Reputation rewards" })).toBeVisible();
  await expect(page).toHaveTitle(/Reputation rewards/);
  await expect(page.getByTestId("reputation-count")).toContainText("only the other side can earn");

  await expect(reward(page, "Pattern: Flarecore Mantle").first().getByTestId("reward-fit")).toHaveText("Tailoring");
  await expect(reward(page, "Formula: Enchant Weapon - Mighty Intellect").first().getByTestId("reward-fit")).toHaveText("Enchanting");
  await expect(reward(page, "Highlander's Cloth Girdle").first().getByTestId("reward-fit")).toHaveText("Warlock");
  await expect(page.locator('[data-testid="reward-fit"][data-tag="general"]').first()).toBeVisible();
  await expect(page.locator('[data-testid="reward-fit"][data-tag="other"]')).toHaveCount(0);
  await expect(factionCard(page, "The Defilers")).toHaveCount(0);
  await expect(factionCard(page, "The League of Arathor")).toHaveCount(1);
});

test("a reward gives its standing, price, vendor with directions, and an instance vendor names the instance", async ({ page }) => {
  await setPlayer(page, "A", "warlock");
  await page.goto(`${REPUTATION}?faction=59`);
  const mantle = reward(page, "Pattern: Flarecore Mantle").first();
  await expect(mantle.getByTestId("reward-standing")).toHaveText("Honored");
  await expect(mantle).toContainText("Blackrock Depths · Inside the instance");
  await expect(mantle).toContainText("18g");
  await expect(mantle).toContainText("Teaches");
  await expect(mantle.getByRole("link", { name: /^Directions to / })).toHaveCount(0);

  const earn = factionCard(page, "Thorium Brotherhood").getByTestId("faction-earn");
  await earn.getByText("How to earn it").click();
  await expect(earn).toContainText("Quests");
});

test("an open-world vendor has its zone, coordinates and World Map directions", async ({ page }) => {
  await setPlayer(page, "A", "warlock");
  await page.goto(`${REPUTATION}?show=all&faction=576`);
  const pattern = reward(page, "Pattern: Might of the Timbermaw").first();
  await expect(pattern).toContainText("Meilosh");
  await expect(pattern).toContainText("Felpaw Village, Felwood · 65.7, 2.8");
  await expect(pattern.getByRole("link", { name: "Directions to Meilosh" })).toHaveAttribute("href", /\/wow-forever\/map\?to=.*&dir=1/);
});

test("a faction new in Forever says how to earn it isn't known", async ({ page }) => {
  await setPlayer(page, "A", "warlock");
  await page.goto(`${REPUTATION}?show=all&faction=2799`);
  const card = factionCard(page, "Theramore Expeditionary Force");
  await expect(card.getByTestId("faction-earn-unknown")).toBeVisible();
  await expect(card.getByTestId("reward-no-source").first()).toBeVisible();
});

test("Show and Faction live in the URL, and professions survive a reload", async ({ page }) => {
  await setPlayer(page, "A", "warlock");
  await page.goto(REPUTATION);
  await page.getByRole("radio", { name: /^Everything/ }).click();
  await expect(page).toHaveURL(/show=all/);
  await expect(page.locator('[data-testid="reward-fit"][data-tag="other"]').first()).toBeVisible();

  await page.getByLabel("Faction").selectOption({ label: "Timbermaw Hold" });
  await expect(page).toHaveURL(/faction=576/);
  await expect(page.getByTestId("reputation-faction")).toHaveCount(1);

  await page.getByRole("button", { name: "Leatherworking" }).click();
  await expect(reward(page, "Pattern: Might of the Timbermaw").first().getByTestId("reward-fit")).toHaveText("Leatherworking");
  await page.reload();
  await expect(page).toHaveURL(/show=all&faction=576/);
  await expect(page.getByRole("button", { name: "Leatherworking" })).toHaveAttribute("aria-pressed", "true");
  const stored = await page.evaluate((key) => window.localStorage.getItem(key), REPUTATION_PROFESSIONS_STORAGE_KEY);
  expect(JSON.parse(stored ?? "[]")).toContain("leatherworking");
});

test("a Horde player sees the Defilers and not the League of Arathor", async ({ page }) => {
  await setPlayer(page, "H", "warlock");
  await page.goto(REPUTATION);
  await expect(factionCard(page, "The Defilers")).toHaveCount(1);
  await expect(factionCard(page, "The League of Arathor")).toHaveCount(0);
});

test.describe("at 375px", () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test("the list fits a phone with 44px controls and no sideways scroll", async ({ page }) => {
    await setPlayer(page, "A", "warlock");
    await page.goto(REPUTATION);
    await expect(page.getByTestId("reputation-reward").first()).toBeVisible();
    expect(await noSideways(page)).toBeLessThanOrEqual(0);
    for (const control of [page.getByLabel("Faction"), page.getByRole("button", { name: "Tailoring" }), page.getByRole("radio", { name: /^Everything/ })]) {
      const box = await control.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    }
  });
});

test("the skeleton mirrors the list while the rewards load, then the list replaces it", async ({ page }) => {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/data\/reputation\/.*\.json/, async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto(REPUTATION);
  const skeleton = page.getByTestId("reputation-skeleton");
  await expect(skeleton).toBeVisible();
  await expect(skeleton).toHaveAttribute("aria-busy", "true");
  await expect(skeleton.getByTestId("reputation-skeleton-filters")).toHaveCount(1);
  await expect(skeleton.getByTestId("reputation-skeleton-card")).toHaveCount(3);
  release();
  await expect(skeleton).toHaveCount(0);
  await expect(page.getByTestId("reputation-filters")).toHaveCount(1);
  await expect(page.getByTestId("reputation-faction").first()).toBeVisible();
});

test("a reward that isn't gear says what it does on hover and on its own page", async ({ page }) => {
  await setPlayer(page, "A", "warlock");
  await page.goto(`${REPUTATION}?faction=469`);
  const link = reward(page, "Dwarven Tradeskill Signpost").getByRole("link", { name: "Dwarven Tradeskill Signpost" });
  await link.hover();
  await expect(page.getByTestId("other-item")).toContainText("Use: Display a sign");
  await link.click();
  const itemPage = page.getByTestId("other-item-page");
  await expect(itemPage).toContainText("Requires Alliance - Neutral");
  await expect(itemPage).toContainText("30 min cooldown");
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await noSideways(page)).toBeLessThanOrEqual(0);
});
