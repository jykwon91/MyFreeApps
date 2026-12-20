/**
 * WoW Forever "Making gold" > Gold from herbs (`/wow-forever/gold#herbs`), with GET /api/wow/prices stubbed.
 *
 * Herbs you can pick at your skill, highest price first (automatic auction prices, nothing typed), each with
 * its subzone, coordinates and Directions; herbs nobody sells are labelled; the Herbalism guide links here.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-gold-herbs
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";

const PRICES = /\/wow\/prices(\?|$)/;
const COLUMNS = ["item_id", "market_value", "min_buyout", "quantity", "listings", "name"];
const UPDATED_AT = "2026-11-06T09:00:00Z";
const AFTER_LAUNCH = new Date("2026-11-06T12:00:00Z");
const PLAYER_KEY = "mga.wowForever.worldMap.player.v1";
const SKILL_KEY = "mga.wowForever.professions.skill.v1";
const HERBS_SHOWN = 6;
const GOLDTHORN = 3821;
const KHADGARS_WHISKER = 3358;
const PEACEBLOOM = 2447;

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
  await page.clock.setFixedTime(AFTER_LAUNCH);
  await page.addInitScript(
    ([playerKey, skillKey]) => {
      window.localStorage.setItem(playerKey, JSON.stringify({ faction: "A", classId: "warlock", zoneId: null, level: 40, position: null }));
      window.localStorage.setItem(skillKey, JSON.stringify({ herbalism: 200 }));
    },
    [PLAYER_KEY, SKILL_KEY],
  );
  await page.route(PRICES, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        region: "us",
        server: "pvp",
        faction: "alliance",
        source_updated_at: UPDATED_AT,
        fetched_at: UPDATED_AT,
        columns: COLUMNS,
        items: [
          [GOLDTHORN, 25_000, 25_000, 20, 5, "Goldthorn"],
          [KHADGARS_WHISKER, 15_000, 15_000, 20, 5, "Khadgar's Whisker"],
          [PEACEBLOOM, 500, 500, 20, 5, "Peacebloom"],
        ],
      }),
    }),
  );
});

test("ranks the herbs you can pick by auction price, with the subzone, coordinates and Directions", async ({ page }) => {
  await page.goto("/wow-forever/gold");
  await page.getByRole("link", { name: "Gold from herbs" }).click();
  const herbs = page.locator("#herbs");
  const list = herbs.getByRole("list", { name: "Best herbs for gold" });
  await expect(list).toBeVisible();
  const rows = list.locator("> li");
  await expect(rows.first()).toContainText("Goldthorn");
  await expect(rows.first()).toContainText("~2g 50s each");
  await expect(rows.first()).toContainText(/Ziata'jai Ruins, Stranglethorn Vale \(\d+, \d+\)/);
  await expect(rows.nth(1)).toContainText("Khadgar's Whisker");
  await expect(rows.last().getByText("no auction price")).toBeVisible();
  await rows.first().getByRole("link", { name: "Directions to Goldthorn in Stranglethorn Vale" }).click();
  await expect(page).toHaveURL(/\/wow-forever\/map\?to=.*dir=1/);
});

test("says which herbs to look for and which to skip, and dims the cheap ones without hiding them", async ({ page }) => {
  await page.goto("/wow-forever/gold");
  const herbs = page.locator("#herbs");
  await expect(herbs.getByTestId("herb-verdict-summary")).toContainText("Look for: Goldthorn, Khadgar's Whisker. Skip: Peacebloom (sell cheap).");
  const cheap = herbs.locator(`[data-herb="${PEACEBLOOM}"]`);
  await expect(cheap).toHaveAttribute("data-verdict", "cheap");
  await expect(cheap.getByText("Not worth the trip")).toBeVisible();
  await expect(herbs.locator(`[data-herb="${GOLDTHORN}"]`).getByText("Not worth the trip")).toHaveCount(0);
});

test("a lower skill lists fewer herbs, and the skill is remembered", async ({ page }) => {
  await page.goto("/wow-forever/gold");
  const herbs = page.locator("#herbs");
  await expect(herbs.getByRole("list", { name: "Best herbs for gold" })).toBeVisible();
  await herbs.getByRole("spinbutton", { name: "Your skill" }).fill("1");
  await expect(herbs.locator("[data-herb]")).toHaveCount(2);
  await expect(herbs.locator("[data-herb]").first()).toContainText(/Peacebloom|Silverleaf/);
  await page.reload();
  await expect(herbs.getByRole("spinbutton", { name: "Your skill" })).toHaveValue("1");
});

test("the Herbalism guide links to the herb ranking", async ({ page }) => {
  await page.goto("/wow-forever/professions?p=herbalism&skill=200");
  await page.getByRole("link", { name: "Best herbs to sell for gold" }).click();
  await expect(page).toHaveURL(/\/wow-forever\/gold\?skill=200#herbs$/);
  await expect(page.locator("#herbs").getByRole("list", { name: "Best herbs for gold" })).toBeVisible();
  await expect(page.locator("#herbs-heading")).toBeInViewport();
});

test("the Herbalism guide's skill from the link, not storage, sets the Gold page's skill", async ({ page }) => {
  await page.addInitScript((skillKey) => window.localStorage.removeItem(skillKey), SKILL_KEY);
  await page.goto("/wow-forever/professions?p=herbalism&skill=1");
  await page.getByRole("link", { name: "Best herbs to sell for gold" }).click();
  const herbs = page.locator("#herbs");
  await expect(herbs.getByRole("spinbutton", { name: "Your skill" })).toHaveValue("1");
  await expect(herbs.locator("[data-herb]")).toHaveCount(2);
});

test("each other spot has its own coordinates and Directions", async ({ page }) => {
  await page.goto("/wow-forever/gold");
  const spot = page.locator("#herbs").getByTestId("herb-other-spot").first();
  await expect(spot).toContainText(/\(\d+, \d+\)/);
  await spot.getByRole("link", { name: /^Directions to / }).click();
  await expect(page).toHaveURL(/\/wow-forever\/map\?to=.*dir=1/);
});

test("with the prices down, lists herbs by spawns with no price slot instead of 'no auction price'", async ({ page }) => {
  await page.route(PRICES, (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await page.goto("/wow-forever/gold");
  const herbs = page.locator("#herbs");
  await expect(herbs.getByText("Ranked by spawns until prices load")).toBeVisible();
  await expect(herbs.locator("[data-herb]").first()).toBeVisible();
  await expect(herbs.getByTestId("herb-price")).toHaveCount(0);
  await expect(herbs.getByTestId("herb-verdict-summary")).toHaveCount(0);
  await expect(herbs.getByText("Not worth the trip")).toHaveCount(0);
  await expect(herbs.getByText("no auction price")).toHaveCount(0);
});

test("shows a skeleton while the herbs load, and never scrolls sideways on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(PRICES, async (route) => {
    await gate;
    await route.fallback();
  });
  await page.goto("/wow-forever/gold");
  const skeleton = page.getByTestId("gold-herbs-skeleton");
  await expect(skeleton).toBeVisible();
  const placeholders = skeleton.getByRole("listitem");
  await expect(placeholders).toHaveCount(HERBS_SHOWN);
  release();
  const list = page.locator("#herbs").getByRole("list", { name: "Best herbs for gold" });
  await expect(list).toBeVisible();
  await expect(list.locator("> li")).toHaveCount(HERBS_SHOWN);
  await expect(skeleton).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
