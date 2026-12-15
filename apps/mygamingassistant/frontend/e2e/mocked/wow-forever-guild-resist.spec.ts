/**
 * The guild Help tab's Resistance fights section (mocked API, made-up characters):
 *   - apart from the usual ranking, one school at a time, with its boss fight and where each number comes from
 *   - best and 2nd best per member and slot, the resistance each gives, a tank's trade-off said as one
 *   - a school nobody has results for says so; what every number assumes and the schools left out, on request
 *   - PvE only; a 375px phone: 44px chips and nothing wider than the screen
 *   - sketched while the results load, then the section in its place
 */
import type { Page, Route } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { MIN_TOUCH_TARGET } from "@platform/ui/test-support/constants/minTouchTarget";
import { PIXEL_PNG } from "@platform/ui/test-support/constants/pixelPng";

const GUILD_PATTERN = (url: URL) => /\/wow\/guilds\/[^/]+$/.test(url.pathname);
const HELP_PATTERN = (url: URL) => /\/wow\/guilds\/[^/]+\/help$/.test(url.pathname);
const SIM_PATTERN = (url: URL) => /\/wow\/guilds\/[^/]+\/sim$/.test(url.pathname);
const SHEET_PATTERN = (url: URL) => /\/wow\/characters\/[^/]+$/.test(url.pathname);
const AT = "2026-12-14T06:00:00Z";
// The two Novice sashes: recipes 55423 and 55424 make items 253885 and 253887.
const ARCANIST = 253885;
const ARDENT = 253887;

function json(route: Route, body: unknown) {
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
}

function guild() {
  const member = (slug: string, name: string, className: string, rank: number) => ({
    slug, name, surname: "", class_name: className, level: 60, equipped_item_level: 50, rank, race: "Human",
    has_render: false, honorable_kills: 0, dungeons_done: 0, dungeon_kills: 0, professions: [],
  });
  return {
    slug: "topdeadcenter", name: "TopDeadCenter", faction: "alliance", roster_size: 2,
    roster_updated_at: AT, unlisted_members: [], refresh_failed: false, refresh_failed_at: null, can_refresh: false,
    refresh_available_at: null, gone: false, gains_window_days: 7, milestones: [],
    members: [member("tailor", "Tailor", "Mage", 0), member("bruiser", "Bruiser", "Warrior", 1)],
  };
}

function help() {
  const base = { surname: "", level: 60, equipped: [], professions_known: true };
  return {
    members: [
      {
        ...base, slug: "tailor", name: "Tailor", class_name: "Mage", recipe_ability_ids: [55423, 55424],
        professions: [{ profession_id: 197, name: "Tailoring", skill: 100, max_skill: 300 }],
      },
      { ...base, slug: "bruiser", name: "Bruiser", class_name: "Warrior", recipe_ability_ids: [], professions: [] },
    ],
  };
}

type Metric = [id: string, outcome: "better" | "worse" | "same", gain: number];

function option(candidate_id: number, name: string, verdict: string, metrics: Metric[], resistance: number | null) {
  return {
    kind: "item", candidate_id, name, crafters: ["tailor"], needs: null, verdict, computed_at: AT, resistance,
    metrics: metrics.map(([id, outcome, gain]) => ({ id, outcome, gain, comparisons: [{ measure: id, outcome }] })),
    not_counted: { gained: [], lost: [], assumptions: [], assumed: { gained: [], lost: [] } },
  };
}

const waist = (options: unknown[]) => [{ slot: "waist", tried: options.length, options, uncounted: [] }];

function sim() {
  const result = (slug: string, slots: unknown[], resistance: unknown[]) => ({
    slug, computed_at: AT, slots, resistance,
    not_counted: { worn: [], abilities: [], assumed: [], crafts: [], assumptions: [] },
  });
  return {
    members: [
      result("tailor", waist([option(ARCANIST, "Novice Arcanist's Sash", "upgrade", [["dps", "better", 0.02]], null)]), [{
        school: "fire", worn: 0, slots: waist([
          option(ARDENT, "Novice Ardent's Sash", "upgrade", [["survival", "better", 0.05], ["dps", "same", 0]], 10),
          option(ARCANIST, "Novice Arcanist's Sash", "upgrade", [["survival", "better", 0.01], ["dps", "same", 0]], 4),
        ]),
      }]),
      result("bruiser", waist([option(ARCANIST, "Novice Arcanist's Sash", "upgrade", [["threat", "better", 0.01]], null)]), [{
        school: "fire", worn: 5, slots: waist([
          option(ARDENT, "Novice Ardent's Sash", "trade_off", [["survival", "better", 0.03], ["threat", "worse", -0.02]], 15),
        ]),
      }]),
    ],
  };
}

async function stub(page: Page, simulation: (route: Route) => Promise<void>) {
  await page.route(GUILD_PATTERN, (route) => json(route, guild()));
  await page.route(HELP_PATTERN, (route) => json(route, help()));
  await page.route(SIM_PATTERN, simulation);
  await page.route(SHEET_PATTERN, (route) => route.fulfill({ status: 404, contentType: "application/json", body: "{}" }));
  await page.route("**/wow/characters/*/render.png", (route) => route.fulfill({ status: 200, contentType: "image/png", body: PIXEL_PNG }));
}

test("the Help tab's resistance fights: apart from the usual ranking, per school, on a 375px phone; PvP leaves them out", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await stub(page, (route) => json(route, sim()));
  await page.goto("/wow-forever/topdeadcenter?tab=help");

  const usual = page.getByRole("region", { name: "Help each other" });
  const resist = page.getByRole("region", { name: "Resistance fights" });
  await expect(resist.getByRole("heading", { name: "Resistance fights" })).toBeVisible({ timeout: 10_000 });
  // The usual ranking has its own cards, with no resistance on them.
  await expect(usual.getByTestId("guild-match-card")).toHaveCount(2);
  await expect(usual.getByTestId("guild-match-sim-resistance")).toHaveCount(0);

  const fire = resist.getByRole("button", { name: "Fire", exact: true });
  await expect(fire).toHaveAttribute("aria-pressed", "true");
  expect((await fire.boundingBox())?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  const fight = resist.getByTestId("guild-resist-fight");
  await expect(fight).toContainText("Ragnaros, Molten Core");
  await expect(fight).toContainText("Wrath of Ragnaros: 1,000 damage");
  await expect(fight).toContainText("Elemental Fire: 2,160 to 2,640 damage (tank only)");
  await fight.getByText("Where the numbers come from").click();
  await expect(fight).toContainText("Forever client spell 20566");

  const cards = resist.getByTestId("guild-match-card");
  await expect(cards).toHaveCount(2);
  // Upgrades first: the tailor's card, best and 2nd best with the resistance each gives.
  const best = cards.first().getByRole("group", { name: "Best", exact: true });
  await expect(best).toContainText("Novice Ardent's Sash");
  await expect(best.getByTestId("guild-match-sim-resistance")).toHaveText("Fire resistance 0 → 10");
  await expect(best.getByTestId("guild-match-sim-gains")).toContainText("5.0% less damage taken");
  await expect(cards.first().getByRole("group", { name: "2nd best", exact: true })).toContainText("Fire resistance 0 → 4");
  // The tank: better survival but worse threat is a trade-off, not an upgrade.
  const tank = cards.nth(1);
  await expect(tank).toContainText("Bruiser");
  await expect(tank.getByTestId("guild-match-sim-gains")).toContainText("Trade-off");
  await expect(tank.getByTestId("guild-match-sim-gains")).toContainText("−2.0% threat");

  await resist.getByText("What every number here assumes").click();
  await expect(resist.getByTestId("guild-resist-assumptions")).toContainText("partial-resist rule");
  await resist.getByText("Why not shadow or arcane").click();
  await expect(resist.getByTestId("guild-resist-left-out")).toContainText("Shadow Flame");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await resist.getByRole("button", { name: "Frost", exact: true }).click();
  await expect(resist.getByTestId("guild-resist-fight")).toContainText("Sapphiron, Naxxramas");
  await expect(resist.getByTestId("guild-resist-empty")).toHaveText("No level 60 member has results for this fight yet.");
  await expect(resist.getByTestId("guild-match-card")).toHaveCount(0);

  await page.getByRole("button", { name: "PvP", exact: true }).click();
  await expect(page.getByRole("region", { name: "Resistance fights" })).toHaveCount(0);
});

test("the resistance fights are sketched while the results load, then shown in their place", async ({ page }) => {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await stub(page, async (route) => {
    await held;
    await json(route, sim());
  });
  await page.goto("/wow-forever/topdeadcenter?tab=help");

  await expect(page.getByTestId("guild-resist-skeleton")).toBeVisible({ timeout: 10_000 });
  release();
  await expect(page.getByRole("region", { name: "Resistance fights" })).toBeVisible();
  await expect(page.getByTestId("guild-resist-skeleton")).toHaveCount(0);
});
