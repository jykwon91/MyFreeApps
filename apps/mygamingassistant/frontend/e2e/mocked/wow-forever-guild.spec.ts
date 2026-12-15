/**
 * WoW Forever guild page (/wow-forever/topdeadcenter; old /wow-forever/guild links redirect) — E2E, network-stubbed.
 *
 *   - tabs (Home / Firsts / Titles / Who can craft? / Roster / Help each other) kept in `?tab=`; older links open
 *     the tab holding what they point at (`?tab=week|arena` and `?board=` open Home); the tab row scrolls sideways on a 375px phone
 *   - the guild badge on a character's sheet opens the guild page, marking that character
 *   - recipe search: who knows a recipe, with their skill; the search lives in the URL
 *   - leaderboards: pick a board, ties share a rank, the board lives in the URL
 *   - gains boards ("This week"): who gained what since when, and who isn't ranked
 *   - faction standing board: pick a faction (in the URL), ranked by tier, an old link falls back, retry
 *   - Hall of Titles: rarity medallions, flavour, challengers; Home holds the Arena, heroes, quests and hot races in that order
 *   - Firsts (own tab after Home): a big legendary card per milestone (and the Race to 60), who got there first and when, "New" for a week, and what's still up for grabs; a milestone is a permanent title; stacked on a 375px phone
 *   - 375px phone: the heroes row snaps sideways inside itself, nothing overflows
 *   - members by rank; a name opens that member's character page, whose back arrow returns to the same guild URL
 *   - search, class filter and column sort, kept in the URL across Back
 *   - nothing matches → Clear filters brings everyone back
 *   - before we have the guild, the page says how to get it collected
 *   - skeleton while loading (banner, tab row, the open tab's body), then the page in the same place
 *   - 375px phone layout: members as cards, nothing overflows
 *   - the Guild menu item: search by name → open a guild; once a character is looked up it opens
 *     their guild, and "Find another guild" gets back to the search (on a phone too)
 *
 * Stubbed: `/wow/guilds/<slug>`, `/wow/guilds/<slug>/recipes`, `/wow/guilds/<slug>/reputations`, `/wow/guilds/<slug>/help`, `/wow/characters/<slug>` and its render.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-guild
 */
import type { Locator, Page, Route } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { MIN_TOUCH_TARGET } from "@platform/ui/test-support/constants/minTouchTarget";
import { PIXEL_PNG } from "@platform/ui/test-support/constants/pixelPng";
import { expectLabelsAboveControls } from "../fixtures/labelsAboveControls";

const GUILD_PATTERN = (url: URL) => /\/wow\/guilds\/[^/]+$/.test(url.pathname);
const RECIPES_PATTERN = (url: URL) => /\/wow\/guilds\/[^/]+\/recipes$/.test(url.pathname);
const SHEET_PATTERN = (url: URL) => /\/wow\/characters\/[^/]+$/.test(url.pathname);
const RENDER_PATTERN = "**/wow/characters/*/render.png";

function member(slug: string, name: string, surname: string, className: string, level: number, itemLevel: number | null, rank: number) {
  return {
    slug,
    name,
    surname,
    class_name: className,
    level,
    item_level: itemLevel,
    honorable_kills: null,
    killing_blows: null,
    deaths_from_players: null,
    total_kills: null,
    total_deaths: null,
    dungeons_done: null,
    dungeon_kills: null, top_boss_kills: null, top_boss_dungeon: null, exalted_reputations: null,
    baseline: null,
    professions: [] as { id: number; skill: number; max_skill: number }[],
    talents: null as null | { tree_id: number; points: number }[],
    rank,
    refreshed_at: new Date(Date.now() - 3_600_000).toISOString(),
    blizzard_updated_at: null as string | null,
  };
}

const DAY_MS = 24 * 3_600_000;

/** A stored UTC day ("2026-12-08") this many days before today. */
function daysAgo(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);
}

function guild() {
  return {
    slug: "topdeadcenter",
    name: "TopDeadCenter",
    faction: "alliance",
    roster_size: 4,
    roster_updated_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    unlisted_members: [{ name: "Fresh Recruit", level: 4, rank: 6, reason: "no_profile" as const }],
    refresh_failed: false,
    refresh_failed_at: null,
    can_refresh: false,
    refresh_available_at: null,
    gone: false,
    gains_window_days: 7,
    members: [
      { ...member("jason-kwon", "Jason", "Kwon", "Warlock", 37, 28, 0), honorable_kills: 40, dungeons_done: 10, dungeon_kills: 4,
        professions: [{ id: 197, skill: 148, max_skill: 225 }] },
      { ...member("big-sue", "Big", "Sue", "Warrior", 60, null, 1), honorable_kills: 40, dungeons_done: 30, dungeon_kills: 6 },
      { ...member("tiny-john", "Tiny", "John", "Mage", 12, 8, 3), honorable_kills: 112, dungeons_done: 5, dungeon_kills: 2 },
    ],
    // Big Sue cleared every dungeon two days ago.
    milestones: [{ key: "all-dungeons", slug: "big-sue", first_seen_day: daysAgo(2) }],
  };
}

function character(slug: string) {
  const [name, surname] = slug.split("-").map((s) => s[0].toUpperCase() + s.slice(1));
  return {
    slug, name, surname, level: 37, race: "Gnome", class_id: 9, class_name: "Warlock", gender: "Female",
    faction: "alliance", guild: "TopDeadCenter", guild_slug: "topdeadcenter", ruleset: "PvP",
    equipped_item_level: 28, last_login: null, has_render: false, items: [], stats: null,
    talents: null, professions: null, reputations: null, pvp: null,
    collections: { mounts: [], pets: [] }, dungeons: null,
  };
}

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

const SIM_PATTERN = (url: URL) => /\/wow\/guilds\/[^/]+\/sim$/.test(url.pathname);

async function stubAll(page: Page) {
  // No simulation has run, unless a test says otherwise.
  await page.route(SIM_PATTERN, (route) => json(route, { members: [] }));
  await page.route(GUILD_PATTERN, (route) => json(route, guild()));
  await page.route(SHEET_PATTERN, (route) => json(route, character(new URL(route.request().url()).pathname.split("/").pop() ?? "")));
  await page.route(RENDER_PATTERN, (route) => route.fulfill({ status: 200, contentType: "image/png", body: PIXEL_PNG }));
}

function memberNames(page: Page) {
  return page.getByRole("table").getByRole("link");
}

test("the guild badge opens the guild page, and a member's name opens their character", async ({ page }) => {
  await stubAll(page);
  await page.goto("/wow-forever/character/jason-kwon");
  await page.getByRole("link", { name: /Guild TopDeadCenter: see its members/ }).click();
  await expect(page).toHaveURL(/\/wow-forever\/topdeadcenter\?me=jason-kwon$/);

  await expect(page.getByRole("heading", { name: "<TopDeadCenter>" })).toBeVisible();
  // The boards everyone ends up topping (Level, Dungeons cleared, professions) are retired. No mock member at 60 has an item
  // level, so the Arena skips that empty board and opens on the first one that ranks someone.
  const arena = page.getByRole("region", { name: "The Arena" });
  await expect(arena.getByRole("button", { name: /^Honorable kills(?! gained)/ })).toHaveAttribute("aria-pressed", "true");
  for (const retired of [/^Level(?!s)/, /^Dungeons cleared/, /^Tailoring/]) await expect(arena.getByRole("button", { name: retired })).toHaveCount(0);
  await expect(arena.getByRole("group", { name: "Professions" })).toHaveCount(0);
  const killsBoard = page.getByRole("list", { name: "Honorable kills leaderboard" }).locator("li");
  await expect(killsBoard).toHaveCount(3);
  await expect(killsBoard.nth(1)).toContainText("Big Sue");
  await expect(killsBoard.nth(2)).toContainText("Jason Kwon");
  await expect(killsBoard.nth(2)).toContainText("You");
  // The Race to 60 is a first now, shown with the other firsts, on their own tab.
  await expect(page.getByTestId("guild-firsts")).toHaveCount(0);
  await page.getByRole("tab", { name: /^Firsts/ }).click();
  const firsts = page.getByTestId("guild-firsts");
  await expect(firsts).toContainText("Race to 60");
  await expect(firsts).toContainText("first to level 60");
  await page.getByRole("tab", { name: "Roster", exact: true }).click();
  await expect(page.getByText("3 of 4 members shown")).toBeVisible();
  await expect(page.getByText(/1 member isn't listed\./)).toBeVisible();
  // The owner can see who the unlisted member is: name, level and rank, from the roster as of its time.
  const unlisted = page.getByTestId("guild-unlisted");
  await expect(unlisted.getByText("Fresh Recruit")).toBeHidden();
  await unlisted.getByText("Who are they?").click();
  await expect(unlisted.getByRole("listitem")).toHaveText(["Fresh Recruit · Level 4 · Rank 6 · We have no profile for them yet"]);
  await expect(unlisted).toContainText("from Blizzard's roster as of");
  // Readable at 375px: a 44px touch target and nothing wider than the screen.
  const desktop = page.viewportSize();
  await page.setViewportSize({ width: 375, height: 800 });
  expect((await unlisted.getByText("Who are they?").boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (desktop) await page.setViewportSize(desktop);
  await expect(memberNames(page)).toHaveText(["Jason Kwon", "Big Sue", "Tiny John"]);

  const guildUrl = new URL(page.url());
  await memberNames(page).filter({ hasText: "Tiny John" }).click();
  await expect(page).toHaveURL(/\/wow-forever\/character\/tiny-john$/);
  await expect(page.getByRole("heading", { name: "Tiny John" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to topdeadcenter" })).toHaveAttribute("href", `${guildUrl.pathname}${guildUrl.search}`);
  await page.getByRole("link", { name: "Back to topdeadcenter" }).click();
  await expect(page).toHaveURL(guildUrl.href);
  await expect(page.getByRole("tab", { name: "Roster", exact: true })).toHaveAttribute("aria-selected", "true");
});

test("search, class filter and sort live in the URL and survive Back", async ({ page }) => {
  await stubAll(page);
  await page.goto("/wow-forever/topdeadcenter?tab=roster");
  await expect(memberNames(page).first()).toBeVisible();
  await expectLabelsAboveControls(page);

  await page.getByRole("table").getByRole("button", { name: "Level", exact: true }).click();
  await expect(memberNames(page)).toHaveText(["Big Sue", "Jason Kwon", "Tiny John"]);
  await expect(page).toHaveURL(/sort=level/);

  await page.getByLabel("Class").selectOption("Mage");
  await expect(memberNames(page)).toHaveText(["Tiny John"]);
  await expect(page.getByRole("status").filter({ hasText: "Showing" })).toHaveText("Showing 1 of 3 members");

  await memberNames(page).first().click();
  await expect(page).toHaveURL(/\/wow-forever\/character\/tiny-john$/);
  await page.goBack();
  await expect(page).toHaveURL(/class=Mage/);
  await expect(memberNames(page)).toHaveText(["Tiny John"]);

  await page.getByLabel("Name").fill("nobody");
  await expect(page.getByText("No members match.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(memberNames(page)).toHaveText(["Jason Kwon", "Big Sue", "Tiny John"]);
  await expect(page).toHaveURL(/\/wow-forever\/topdeadcenter\?tab=roster$/);
});

test("profession chips: one tap shows only members who have it, sorted by skill, their professions with skill and rank shown, kept in the URL across Back, on a phone too", async ({ page }) => {
  await stubAll(page);
  await page.goto("/wow-forever/topdeadcenter?tab=roster");

  const chips = page.getByRole("group", { name: "Profession" }).getByRole("button");
  await expect(chips).toHaveText(["All 3", "Tailoring 1"]);
  await expect(chips.getByTestId(/^game-icon/)).toHaveCount(1);
  for (const chip of await chips.all()) expect((await chip.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await chips.filter({ hasText: "Tailoring" }).click();
  await expect(page).toHaveURL(/prof=tailoring&sort=skill/);
  await expect(page.getByLabel("Sort by")).toHaveValue("skill");
  await expect(memberNames(page)).toHaveText(["Jason Kwon"]);
  await expect(page.getByRole("columnheader", { name: "Professions" })).toBeVisible();
  const professions = page.getByRole("table").getByTestId("guild-member-professions").first();
  await expect(professions).toContainText("Tailoring");
  await expect(professions).toContainText("148 / 225");
  await expect(professions).toContainText("Expert");
  await expect(professions.getByTestId(/^game-icon/).first()).toBeVisible();

  await memberNames(page).first().click();
  await expect(page).toHaveURL(/\/wow-forever\/character\/jason-kwon$/);
  await page.goBack();
  await expect(page).toHaveURL(/prof=tailoring/);
  await expect(memberNames(page)).toHaveText(["Jason Kwon"]);

  await page.setViewportSize({ width: 375, height: 812 });
  const cards = page.getByRole("list", { name: "Guild members" }).locator("li");
  await expect(cards).toHaveCount(1);
  await expect(cards.first().getByTestId("guild-member-professions")).toContainText("Tailoring148 / 225Expert");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await chips.filter({ hasText: "Tailoring" }).click();
  await expect(cards).toHaveCount(3);
  await expect(page).not.toHaveURL(/prof=|sort=/);
});

test("before we have the guild, the page says how to get it collected", async ({ page }) => {
  await page.route(GUILD_PATTERN, (route) => json(route, { detail: "guild_not_found" }, 404));
  await page.goto("/wow-forever/topdeadcenter");
  await expect(page.getByText(/We don't have <TopDeadCenter> yet/)).toBeVisible();
  await page.getByRole("link", { name: "Look up a character" }).click();
  await expect(page).toHaveURL(/\/wow-forever\/character$/);
});

test("skeleton while loading, then the member list in the same place", async ({ page }) => {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(GUILD_PATTERN, async (route) => {
    await held;
    await json(route, guild());
  });
  await page.goto("/wow-forever/topdeadcenter?board=honorable-kills");
  const skeleton = page.getByTestId("guild-page-skeleton");
  await expect(skeleton).toBeVisible();
  await expect(page.getByTestId("guild-banner-skeleton")).toBeVisible();
  await expect(page.getByTestId("guild-tabs-skeleton")).toBeVisible();
  await expect(page.getByTestId("guild-firsts-skeleton")).toHaveCount(0);
  await expect(page.getByTestId("guild-leaderboard-skeleton")).toBeVisible();
  await expect(page.getByTestId("guild-podium-skeleton")).toBeVisible();
  await expect(page.getByTestId("guild-heroes-skeleton")).toBeVisible();
  await expect(page.getByTestId("guild-roster-skeleton")).toHaveCount(0);
  const skeletonBox = await skeleton.boundingBox();
  const podiumHeights = async (cards: Locator) =>
    cards.evaluateAll((els) => els.slice(0, 2).map((e) => e.getBoundingClientRect().height));
  const skeletonCards = await podiumHeights(page.getByTestId("guild-podium-skeleton").locator(":scope > div:first-child > div"));

  release();
  await expect(skeleton).toHaveCount(0);
  const summary = page.getByRole("region", { name: "Guild", exact: true });
  await expect(summary).toBeVisible();
  const summaryBox = await summary.boundingBox();
  expect(Math.abs((summaryBox?.x ?? 0) - (skeletonBox?.x ?? 0))).toBeLessThan(2);
  await expect(page.getByRole("tab", { name: "Home", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("region", { name: "The Arena" })).toBeVisible();
  // The podium skeleton is the loaded podium's size, so the board doesn't jump when it arrives.
  const loadedCards = await podiumHeights(page.getByRole("list", { name: "Honorable kills leaderboard" }).locator("li"));
  loadedCards.forEach((height, i) => expect(Math.abs(height - skeletonCards[i])).toBeLessThan(4));
});

test("Firsts tab: skeleton mirrors the loaded section, Home does not show it", async ({ page }) => {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(GUILD_PATTERN, async (route) => {
    await held;
    await json(route, guild());
  });
  await page.goto("/wow-forever/topdeadcenter?tab=firsts");
  const skeleton = page.getByTestId("guild-firsts-skeleton");
  await expect(skeleton).toBeVisible();
  await expect(page.getByTestId("guild-shoutout-skeleton")).toHaveCount(0);
  const skeletonBox = await skeleton.boundingBox();
  const skeletonCards = await skeleton.locator(":scope > div:nth-child(2) > div").count();
  release();
  await expect(skeleton).toHaveCount(0);
  const firsts = page.getByTestId("guild-firsts");
  await expect(firsts).toBeVisible();
  const box = await firsts.boundingBox();
  expect(Math.abs((box?.x ?? 0) - (skeletonBox?.x ?? 0))).toBeLessThan(2);
  expect(Math.abs((box?.width ?? 0) - (skeletonBox?.width ?? 0))).toBeLessThan(2);
  expect(skeletonCards).toBeGreaterThan(0);
  await expect(page.getByRole("region", { name: "The Arena" })).toHaveCount(0);
});

test("375px phone layout: members as cards and nothing overflows", async ({ page }) => {
  await stubAll(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/wow-forever/topdeadcenter?tab=roster");
  const cards = page.getByRole("list", { name: "Guild members" }).locator("li");
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toContainText("Level 37 · Warlock · item level 28 · Guild master");
  await expect(page.getByRole("table")).toBeHidden();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("leaderboards: pick a board, ties share a rank, and the board survives Back", async ({ page }) => {
  await stubAll(page);
  await page.goto("/wow-forever/topdeadcenter");

  const tile = page.getByRole("button", { name: /^Honorable kills(?! gained)/ });
  await expect(tile).toContainText("Tiny John");
  await expect(tile).toContainText("112");
  await page.getByRole("button", { name: /^Killing blows(?! gained)/ }).click();
  await expect(page).toHaveURL(/board=killing-blows/);
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/board=honorable-kills/);
  const rows = page.getByRole("list", { name: "Honorable kills leaderboard" }).locator("li");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Tiny John");
  await expect(rows.nth(0)).toContainText("112");
  // Big Sue and Jason Kwon tie on 40: both are 2nd, by name.
  await expect(rows.nth(1)).toContainText(/^2.*Big Sue/);
  await expect(rows.nth(2)).toContainText(/^2.*Jason Kwon/);

  await rows.nth(2).getByRole("link", { name: "Jason Kwon" }).click();
  await expect(page).toHaveURL(/\/wow-forever\/character\/jason-kwon$/);
  await page.goBack();
  await expect(page.getByRole("button", { name: /^Honorable kills(?! gained)/ })).toHaveAttribute("aria-pressed", "true");
});

test("leaderboards look like a game's: a podium with 1st in the middle, medals, class colours; stacked on a phone", async ({ page }) => {
  await stubAll(page);
  await page.goto("/wow-forever/topdeadcenter?board=honorable-kills");

  const board = page.getByRole("list", { name: "Honorable kills leaderboard" });
  const cards = board.locator("li");
  await expect(cards).toHaveCount(3);
  // Reading order stays 1st, 2nd, 2nd; screen readers hear the place.
  await expect(cards.nth(0)).toContainText("1st place");
  await expect(cards.nth(1)).toContainText("2nd place (tied)");
  const [first, second, third] = await Promise.all([0, 1, 2].map((i) => cards.nth(i).boundingBox()));
  // Wide screens: 1st stands in the middle, taller than the cards beside it.
  expect(second!.x).toBeLessThan(first!.x);
  expect(first!.x).toBeLessThan(third!.x);
  expect(first!.height).toBeGreaterThan(second!.height);
  // All three stand in their gear (a silhouette here: no backend), 1st's picture the biggest.
  const picture = (i: number) => cards.nth(i).locator('[data-testid="guild-podium-render"], [data-testid="guild-podium-render-missing"]');
  for (const i of [0, 1, 2]) await expect(picture(i)).toHaveCount(1);
  const [firstPic, secondPic] = await Promise.all([picture(0).boundingBox(), picture(1).boundingBox()]);
  expect(firstPic!.height).toBeGreaterThan(secondPic!.height);
  // Each card's bar sits inside it, under the number.
  for (const [i, value] of ["112", "40", "40"].entries()) {
    const card = (await cards.nth(i).boundingBox())!;
    const bar = (await cards.nth(i).locator("span[style*='width']").boundingBox())!;
    const number = (await cards.nth(i).getByText(value, { exact: true }).boundingBox())!;
    expect(bar.y).toBeGreaterThan(number.y + number.height - 1);
    expect(bar.x).toBeGreaterThanOrEqual(card.x);
    expect(bar.x + bar.width).toBeLessThanOrEqual(card.x + card.width);
    expect(bar.y + bar.height).toBeLessThanOrEqual(card.y + card.height);
  }
  // Names wear their class colour (Tiny John is a Mage).
  const mageName = cards.nth(0).getByRole("link", { name: "Tiny John" });
  await expect(mageName).not.toHaveCSS("color", await page.locator("body").evaluate((b) => getComputedStyle(b).color));

  // Every board is its own tile, whatever its category.
  const kills = page.getByRole("button", { name: /^Honorable kills(?! gained)/ });
  await page.getByRole("button", { name: /^Exalted reputations/ }).click();
  await expect(page).toHaveURL(/board=exalted/);

  await page.setViewportSize({ width: 375, height: 812 });
  await kills.click();
  // The answer scrolls into view under the tiles.
  await expect(cards.nth(0)).toBeInViewport();
  const stacked = await Promise.all([0, 1, 2].map((i) => cards.nth(i).boundingBox()));
  // A phone: one column, in rank order.
  expect(stacked[0]!.y).toBeLessThan(stacked[1]!.y);
  expect(stacked[1]!.y).toBeLessThan(stacked[2]!.y);
  expect(Math.abs(stacked[0]!.x - stacked[1]!.x)).toBeLessThan(2);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  // The section fits the screen (the page clips sideways overflow, so check the box).
  const section = await page.getByRole("region", { name: "The Arena" }).boundingBox();
  expect(section!.x + section!.width).toBeLessThanOrEqual(375);
  // A phone's row of tiles scrolls sideways, the next one peeking in.
  const next = await page.getByRole("button", { name: /^Killing blows(?! gained)/ }).boundingBox();
  expect(next!.x).toBeLessThan(375);
  // On each card the name has room: it stays left of the number, on one line.
  for (const [i, value] of ["112", "40", "40"].entries()) {
    const name = await cards.nth(i).getByRole("link").boundingBox();
    const number = await cards.nth(i).getByText(value, { exact: true }).boundingBox();
    expect(name!.x + name!.width).toBeLessThanOrEqual(number!.x);
    expect(name!.height).toBeLessThanOrEqual(46);
  }
});

test("Hall of Titles: medallion badges by a leader's name (rarest first), every title and holder in the hall, on a phone too", async ({ page }) => {
  const g = guild();
  const kb = [1, 2, 5];
  await page.route(GUILD_PATTERN, (route) =>
    json(route, { ...g, members: g.members.map((m, i) => ({ ...m, killing_blows: kb[i] })) }),
  );
  await page.route(SHEET_PATTERN, (route) => json(route, character(new URL(route.request().url()).pathname.split("/").pop() ?? "")));
  await page.goto("/wow-forever/topdeadcenter?tab=titles");

  // The hall: Tiny John leads honorable kills (112) and killing blows; Big Sue holds the dungeon milestone.
  const strip = page.getByRole("region", { name: "Hall of Titles" });
  await expect(strip).toContainText("Not in-game titles");
  const cards = strip.getByRole("listitem");
  await expect(cards).toHaveCount(4);
  await expect(cards.filter({ hasText: "Crypt Crawler" }).getByRole("link")).toHaveText("Big Sue");
  await expect(cards.filter({ hasText: "Dungeon Delver" }).getByRole("link")).toHaveText("Big Sue");
  await expect(cards.filter({ hasText: "Dungeon Delver" })).toContainText("Legendary");
  const bloodletter = cards.filter({ hasText: "Bloodletter" });
  await expect(bloodletter).toContainText("most honorable kills · 112");
  await expect(bloodletter).toContainText("Legendary");
  await expect(bloodletter).toContainText("The battlemasters know this name by heart.");
  await expect(bloodletter).toContainText("Closest challenger: Big Sue, 72 HKs behind");
  await expect(bloodletter.getByRole("link")).toHaveText("Tiny John");
  // Permanent milestone titles lead the hall, then the board titles rarest first.
  await expect(cards.nth(0)).toContainText("Dungeon Delver");
  await expect(cards.nth(1)).toContainText("Bloodletter");

  // By the name in the member table (Roster tab): up to three titles, rarest first, so both show and there's no "+N".
  await page.getByRole("tab", { name: "Roster", exact: true }).click();
  const row = page.getByRole("table").getByRole("row").filter({ hasText: "Tiny John" });
  await expect(row).toContainText("Guild title: Bloodletter (most honorable kills)");
  await expect(row.getByText("Deathblow", { exact: true })).toBeVisible();
  await expect(row.getByRole("button", { name: /more guild title/ })).toHaveCount(0);
  // A member with no title gets no badge.
  await expect(page.getByRole("table").getByRole("row").filter({ hasText: "Jason Kwon" })).not.toContainText("Guild title");

  await page.setViewportSize({ width: 375, height: 812 });
  const card = page.getByRole("list", { name: "Guild members" }).getByRole("listitem").filter({ hasText: "Tiny John" });
  await expect(card).toContainText("Bloodletter");
  await expect(card).toContainText("Deathblow");
  const medallion = await card.locator("span[aria-hidden='true'].border-2").first().boundingBox();
  expect(medallion!.height).toBeGreaterThanOrEqual(28);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

/** Three members with gains on all five "This week" boards and close races, for the fun sections. */
function funGuild() {
  const base = guild();
  const since = (level: number, hk: number, kb: number, tk: number, dungeons: number) => ({
    day: "2026-11-05", level, honorable_kills: hk, killing_blows: kb, total_kills: tk, dungeons_done: dungeons,
  });
  const stats = (hk: number, kb: number, tk: number, dungeons: number) => ({
    honorable_kills: hk, killing_blows: kb, total_kills: tk, dungeons_done: dungeons,
  });
  return {
    ...base,
    roster_size: 3,
    members: [
      { ...base.members[0], ...stats(400, 30, 500, 6), baseline: since(35, 300, 20, 400, 3) },
      { ...base.members[1], ...stats(380, 28, 450, 5), baseline: since(60, 300, 20, 400, 3) },
      { ...base.members[2], ...stats(360, 5, 100, 1), baseline: since(12, 300, 3, 90, 0) },
    ],
  };
}

function gainsGuild() {
  const base = guild();
  const since = (hk: number) => ({
    day: "2026-11-12", level: null, honorable_kills: hk, killing_blows: null, total_kills: null, dungeons_done: null,
  });
  return {
    ...base,
    members: [
      { ...base.members[0], baseline: since(40) },
      base.members[1],
      { ...base.members[2], baseline: since(100) },
    ],
  };
}

test("gains board: who gained what since when, who isn't ranked and why, on a phone too", async ({ page }) => {
  await stubAll(page);
  await page.route(GUILD_PATTERN, (route) => json(route, gainsGuild()));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/wow-forever/topdeadcenter?me=big-sue");

  await page.getByRole("button", { name: /^Honorable kills gained/ }).click();
  await expect(page).toHaveURL(/board=honorable-kills-gained/);
  const rows = page.getByRole("list", { name: "Honorable kills gained leaderboard" }).locator("li");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Tiny John");
  await expect(rows.first()).toContainText("Mage · since Nov 12");
  await expect(rows.first()).toContainText("+12");
  await expect(page.getByText("1 member had no gain, so they're not ranked.")).toBeVisible();
  await expect(page.getByText("1 member needs a second lookup on another day to show a gain.")).toBeVisible();
  await expect(page.getByText(/Your character has no gain here yet/)).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: /^Levels gained/ }).click();
  await expect(page.getByText(/No gains to show yet/)).toBeVisible();
});

function recipeSearch(query: string) {
  const known = query.toLowerCase().includes("linen");
  return {
    query,
    truncated: false,
    recipes: known
      ? [{
          id: 2359, name: "Bolt of Linen Cloth", profession_id: 197,
          crafters: [
            { slug: "jason-kwon", name: "Jason", surname: "Kwon", class_name: "Warlock", skill: 148, max_skill: 225 },
            { slug: "tiny-john", name: "Tiny", surname: "John", class_name: "Mage", skill: null, max_skill: null },
          ],
        }]
      : [],
  };
}

test("recipe search: who knows it and their skill, kept in the URL across Back", async ({ page }) => {
  await stubAll(page);
  const asked: string[] = [];
  await page.route(RECIPES_PATTERN, (route) => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    asked.push(q);
    return json(route, recipeSearch(q));
  });
  await page.goto("/wow-forever/topdeadcenter?tab=crafting");
  await expect(page.getByLabel("Recipe", { exact: true })).toBeVisible();
  await expectLabelsAboveControls(page);

  await page.getByLabel("Recipe", { exact: true }).fill("l");
  await page.waitForTimeout(600);
  expect(asked).toEqual([]);

  await page.getByLabel("Recipe", { exact: true }).fill("linen");
  await expect(page).toHaveURL(/recipe=linen/);
  const results = page.getByRole("list", { name: "Matching recipes" });
  await expect(results).toContainText("Bolt of Linen Cloth");
  await expect(results).toContainText("Tailoring");
  await expect(page.getByText('1 recipe matching "linen"')).toBeVisible();
  const who = page.getByRole("list", { name: "Who knows Bolt of Linen Cloth" }).locator("li");
  await expect(who).toHaveCount(1);
  await expect(who.nth(0)).toContainText("Jason Kwon");
  await expect(who.nth(0)).toContainText("148 / 225");
  expect(asked).toEqual(["linen"]);

  await page.getByRole("button", { name: "Show 1 more" }).click();
  await expect(who).toHaveCount(2);
  await who.nth(1).getByRole("link", { name: "Tiny John" }).click();
  await expect(page).toHaveURL(/\/wow-forever\/character\/tiny-john$/);
  await page.goBack();
  await expect(page).toHaveURL(/recipe=linen/);
  await expect(page.getByLabel("Recipe", { exact: true })).toHaveValue("linen");
  await expect(results).toContainText("Bolt of Linen Cloth");

  await page.getByLabel("Recipe", { exact: true }).fill("zzz");
  await expect(page.getByText(/Nobody in the guild knows a recipe matching "zzz"/)).toBeVisible();
});

test("recipe search: only the top crafter shows until you ask for the rest", async ({ page }) => {
  await stubAll(page);
  await page.route(RECIPES_PATTERN, (route) => json(route, recipeSearch("linen")));
  await page.goto("/wow-forever/topdeadcenter?tab=crafting&recipe=linen");

  const who = page.getByRole("list", { name: "Who knows Bolt of Linen Cloth" }).locator("li");
  const toggle = page.getByRole("button", { name: "Show 1 more" });
  await expect(who).toHaveCount(1);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect((await toggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

  await toggle.click();
  await expect(who).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Show fewer" })).toHaveAttribute("aria-expanded", "true");

  await page.getByRole("button", { name: "Show fewer" }).click();
  await expect(who).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Show 1 more" })).toBeVisible();
});

test("recipe search: a problem offers a retry, and the 375px phone layout doesn't overflow", async ({ page }) => {
  await stubAll(page);
  let fail = true;
  await page.route(RECIPES_PATTERN, (route) => {
    if (fail) return json(route, { detail: "boom" }, 500);
    return json(route, recipeSearch(new URL(route.request().url()).searchParams.get("q") ?? ""));
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/wow-forever/topdeadcenter?recipe=linen");

  await expect(page.getByText("Couldn't search the guild's recipes.")).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: /Try again|Retry/ }).click();
  await expect(page.getByRole("list", { name: "Matching recipes" })).toContainText("Bolt of Linen Cloth");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

const REPUTATIONS_PATTERN = (url: URL) => /\/wow\/guilds\/[^/]+\/reputations$/.test(url.pathname);
const FACTIONS = [{ id: 47, name: "Ironforge", members: 3 }, { id: 72, name: "Stormwind", members: 1 }];

/** The reputations endpoint: Stormwind when asked, otherwise (default or unknown faction) Ironforge. */
function reputationsFor(url: URL) {
  if (url.searchParams.get("faction") === "72") {
    return { faction_id: 72, factions: FACTIONS, standings: [{ slug: "tiny-john", tier: 4, value: 100, max: 6000 }] };
  }
  return {
    faction_id: 47,
    factions: FACTIONS,
    standings: [
      { slug: "jason-kwon", tier: 5, value: 6550, max: 12000 },
      { slug: "big-sue", tier: 6, value: 20, max: 21000 },
      { slug: "tiny-john", tier: 5, value: 6550, max: 12000 },
    ],
  };
}

test("faction standing board: pick a faction, standings rank by tier, an old link falls back", async ({ page }) => {
  await stubAll(page);
  await page.route(REPUTATIONS_PATTERN, (route) => json(route, reputationsFor(new URL(route.request().url()))));
  await page.goto("/wow-forever/topdeadcenter?board=faction&faction=999");

  // Nobody has met faction 999: the board shows the faction most members have met, and the URL says so.
  await expect(page).toHaveURL(/faction=47/);
  await expect(page.getByLabel("Faction", { exact: true })).toHaveValue("47");
  const rows = page.getByRole("list", { name: "Ironforge standing leaderboard" }).locator("li");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText(/^1.*Big Sue.*Revered/);
  await expect(rows.nth(1)).toContainText(/^2.*Jason Kwon.*6,550 \/ 12,000.*Honored/);
  await expect(rows.nth(2)).toContainText(/^2.*Tiny John/);

  await page.getByLabel("Faction", { exact: true }).selectOption("72");
  await expect(page).toHaveURL(/faction=72/);
  const stormwind = page.getByRole("list", { name: "Stormwind standing leaderboard" }).locator("li");
  await expect(stormwind).toHaveCount(1);
  await expect(stormwind.first()).toContainText("Friendly");
  await expect(page.getByText("2 members have no standing with Stormwind that we know of, so they're not ranked.")).toBeVisible();

  await stormwind.first().getByRole("link", { name: "Tiny John" }).click();
  await expect(page).toHaveURL(/\/wow-forever\/character\/tiny-john$/);
  await page.goBack();
  await expect(page.getByLabel("Faction", { exact: true })).toHaveValue("72");

  await page.setViewportSize({ width: 375, height: 812 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("faction standing board: a problem offers a retry that brings the standings in", async ({ page }) => {
  await stubAll(page);
  let failures = 1;
  await page.route(REPUTATIONS_PATTERN, (route) => {
    if (failures-- > 0) return json(route, { detail: "boom" }, 500);
    return json(route, reputationsFor(new URL(route.request().url())));
  });
  await page.goto("/wow-forever/topdeadcenter?board=faction");

  await expect(page.getByText("Couldn't load reputation standings. Check your connection and try again.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^One faction's standing/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("list", { name: "Ironforge standing leaderboard" }).locator("li")).toHaveCount(3);
});

// --- the topdeadcenter menu item (/wow-forever/topdeadcenter) ------------------

test("The topdeadcenter menu item opens its guild page, and an old link to any guild lands there too, on a phone", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (/\/wow\/guilds\/[^/]+$/.test(path)) asked.push(path.split("/").pop() ?? "");
  });
  await stubAll(page);
  await page.goto("/wow-forever");
  await page.getByRole("link", { name: "topdeadcenter", exact: true }).first().click();
  await expect(page).toHaveURL(/\/wow-forever\/topdeadcenter$/);
  await expect(page.getByRole("heading", { name: "<TopDeadCenter>" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Find another guild/ })).toHaveCount(0);

  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/wow-forever/guild/dead-men-walking?me=big-sue");
  await expect(page).toHaveURL(/\/wow-forever\/topdeadcenter\?me=big-sue$/);
  await expect(page.getByRole("heading", { name: "<TopDeadCenter>" })).toBeVisible();
  await page.goto("/wow-forever/guild?tab=roster");
  await expect(page).toHaveURL(/\/wow-forever\/topdeadcenter\?tab=roster$/);
  await expect(page.getByRole("tab", { name: "Roster", selected: true })).toBeVisible();
  expect(new Set(asked)).toEqual(new Set(["topdeadcenter"]));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("375px phone: heroes snap sideways inside their own row, hot races and your quests fit, nothing overflows", async ({ page }) => {
  await stubAll(page);
  await page.route(GUILD_PATTERN, (route) => json(route, funGuild()));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/wow-forever/topdeadcenter?me=tiny-john");

  // The banner: the guild's name, and three brag chips.
  const banner = page.getByRole("region", { name: "Guild", exact: true });
  await expect(banner).toContainText("<TopDeadCenter>");
  await expect(banner.getByRole("list", { name: "Guild totals" }).getByRole("listitem")).toHaveText([
    "1,140 honorable kills", "12 dungeons completed", "1 of 3 at level 60",
  ]);

  // This week's heroes: one card per gains board, labelled as a rolling window, scrolling inside the row.
  const heroes = page.getByRole("region", { name: "This week's heroes" });
  await expect(heroes).toContainText("last 7 days");
  await expect(heroes).not.toContainText(/reset/i);
  const strip = page.getByRole("list", { name: "This week's heroes" });
  const cards = strip.getByRole("listitem");
  await expect(cards).toHaveCount(5);
  await expect(cards.filter({ hasText: "Honorable kills gained" })).toContainText("+100");
  await expect(cards.filter({ hasText: "Honorable kills gained" })).toContainText("Big Sue is 20 HKs behind — defend the crown!");
  const row = await strip.evaluate((el) => ({
    scrolls: el.scrollWidth > el.clientWidth,
    snap: getComputedStyle(el).scrollSnapType,
    right: el.getBoundingClientRect().right,
  }));
  expect(row.scrolls).toBe(true);
  expect(row.snap).toContain("x");
  expect(row.right).toBeLessThanOrEqual(375);
  const heroLink = await cards.first().getByRole("link").boundingBox();
  expect(heroLink!.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);

  // Your quests: the viewer's closest steals, at most three, each naming the title and who holds it.
  const quests = page.getByRole("list", { name: "Your quests" }).getByRole("listitem");
  const questCount = await quests.count();
  expect(questCount).toBeGreaterThanOrEqual(1);
  expect(questCount).toBeLessThanOrEqual(3);
  await expect(quests.first()).toContainText(/to take .+ from /);

  // Hot races: duel cards, two names and a VS, inside the screen.
  const duels = page.getByRole("list", { name: "Hot races" }).getByRole("listitem");
  await expect(duels).toHaveCount(3);
  await expect(duels.first()).toContainText("Honorable kills · Bloodletter");
  await expect(duels.first()).toContainText("VS");
  await expect(duels.first().getByRole("link")).toHaveText(["Jason Kwon", "Big Sue"]);
  for (const i of [0, 1, 2]) {
    const box = (await duels.nth(i).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(375);
  }

  // Home runs the Arena, then heroes, quests, hot races; the tabs run Home to Help each other.
  const names = ["The Arena", "This week's heroes", "Your quests", "Hot races"];
  const tops = await Promise.all(names.map(async (name) => (await page.getByRole("region", { name }).boundingBox())!.y));
  expect([...tops].sort((a, b) => a - b)).toEqual(tops);
  await expect(page.getByRole("tablist", { name: "Guild sections" }).getByRole("tab")).toHaveText([
    "Home", /^Firsts/, "Titles", "Who can craft?", "Roster", "Help each other",
  ]);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("without ?me= your quests become a one-line nudge, and the Roster tab lists the members", async ({ page }) => {
  await stubAll(page);
  await page.route(GUILD_PATTERN, (route) => json(route, funGuild()));
  await page.goto("/wow-forever/topdeadcenter");
  await expect(page.getByRole("region", { name: "Your quests" })).toHaveCount(0);
  await expect(page.getByText(/Want your own quests\?/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Look up your character" })).toHaveAttribute("href", "/wow-forever/character");

  await expect(page.getByRole("table")).toHaveCount(0);
  await page.getByRole("tab", { name: "Roster", exact: true }).click();
  await expect(page.getByRole("region", { name: "Roll call (3)" })).toBeVisible();
  await expect(memberNames(page)).toHaveCount(3);
});

test("375px phone: the tab row scrolls sideways, tabs are 44px tall, and a link to the last tab shows it", async ({ page }) => {
  await stubAll(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/wow-forever/topdeadcenter?tab=roster");
  const roster = page.getByRole("tab", { name: "Roster", exact: true });
  await expect(roster).toHaveAttribute("aria-selected", "true");
  await expect(roster).toBeInViewport();
  const rosterBox = (await roster.boundingBox())!;
  expect(rosterBox.x + rosterBox.width).toBeLessThanOrEqual(375);
  const tabs = page.getByRole("tablist", { name: "Guild sections" }).getByRole("tab");
  await expect(tabs).toHaveCount(6);
  for (const i of [0, 1, 2, 3, 4, 5]) {
    const box = (await tabs.nth(i).boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a new first puts a dot on the Firsts tab; none, no dot", async ({ page }) => {
  await stubAll(page);
  await page.goto("/wow-forever/topdeadcenter");
  await expect(page.getByTestId("tab-badge-firsts")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Firsts (new first)" })).toBeVisible();
  await page.route(GUILD_PATTERN, (route) => json(route, { ...guild(), milestones: [{ key: "all-dungeons", slug: "big-sue", first_seen_day: daysAgo(30) }] }));
  await page.reload();
  await expect(page.getByRole("tab", { name: "Firsts", exact: true })).toBeVisible();
  await expect(page.getByTestId("tab-badge-firsts")).toHaveCount(0);
});

test("an old ?board= link opens Home, the Arena on it, with no tab in the URL", async ({ page }) => {
  await stubAll(page);
  await page.goto("/wow-forever/topdeadcenter?board=honorable-kills");
  await expect(page.getByRole("tab", { name: "Home", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("region", { name: "The Arena" })).toBeVisible();
  await expect(page).toHaveURL(/\/wow-forever\/topdeadcenter\?board=honorable-kills$/);
});

for (const old of ["week", "arena"]) {
  test(`an old ?tab=${old} link opens Home and drops the tab from the URL`, async ({ page }) => {
    await stubAll(page);
    await page.goto(`/wow-forever/topdeadcenter?me=big-sue&tab=${old}`);
    await expect(page.getByRole("tab", { name: "Home", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("region", { name: "The Arena" })).toBeVisible();
    await expect(page).toHaveURL(/\/wow-forever\/topdeadcenter\?me=big-sue$/);
  });
}

test("picking a tab keeps it in the URL and the skeleton sketches the open tab", async ({ page }) => {
  await stubAll(page);
  await page.goto("/wow-forever/topdeadcenter");
  await page.getByRole("tab", { name: "Titles", exact: true }).click();
  await expect(page).toHaveURL(/tab=titles/);
  await expect(page.getByRole("region", { name: "Hall of Titles" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("tab", { name: "Titles", exact: true })).toHaveAttribute("aria-selected", "true");

  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.unroute(GUILD_PATTERN);
  await page.route(GUILD_PATTERN, async (route) => {
    await held;
    await json(route, guild());
  });
  await page.goto("/wow-forever/topdeadcenter?tab=roster");
  await expect(page.getByTestId("guild-tabs-skeleton")).toBeVisible();
  await expect(page.getByTestId("guild-roster-skeleton")).toBeVisible();
  // The profession chips' row, as the loaded tab has it above the toolbar.
  await expect(page.getByTestId("guild-roster-skeleton-chips")).toBeVisible();
  await expect(page.getByTestId("guild-heroes-skeleton")).toHaveCount(0);
  release();
  await expect(page.getByTestId("guild-page-skeleton")).toHaveCount(0);
  await expect(memberNames(page)).toHaveCount(3);
  await expect(page.getByTestId("guild-profession-chips")).toBeVisible();
});

test("roster: spec column shows the dominant spec for members with talent data, and nothing for members without", async ({ page }) => {
  const g = guild();
  // Give Jason Kwon Affliction spec (355 = Affliction, 354 = Demonology)
  const membersWithTalents = g.members.map((m) =>
    m.slug === "jason-kwon"
      ? { ...m, talents: [{ tree_id: 355, points: 23 }, { tree_id: 354, points: 8 }] }
      : m,
  );
  await page.route(GUILD_PATTERN, (route) => json(route, { ...g, members: membersWithTalents }));
  await page.route(SHEET_PATTERN, (route) => json(route, character(new URL(route.request().url()).pathname.split("/").pop() ?? "")));
  await page.goto("/wow-forever/topdeadcenter?tab=roster");

  // The Spec column header is visible at desktop width.
  await expect(page.getByRole("columnheader", { name: "Spec" })).toBeVisible();

  // Jason Kwon has Affliction as the dominant spec (23 points beats Demonology's 8).
  const jasonRow = page.getByRole("table").getByRole("row").filter({ hasText: "Jason Kwon" });
  const jasonSpec = jasonRow.getByTestId("guild-member-spec");
  await expect(jasonSpec).toContainText("Affliction");
  // The spec icon appears alongside the name.
  await expect(jasonSpec.getByTestId(/^game-icon/)).toBeVisible();

  // Members with null talents show an empty spec cell (the component renders nothing).
  const bigSueRow = page.getByRole("table").getByRole("row").filter({ hasText: "Big Sue" });
  await expect(bigSueRow.getByTestId("guild-member-spec")).toHaveCount(0);
});

test("375px phone: spec line appears in the card when talent data is present", async ({ page }) => {
  const g = guild();
  const membersWithTalents = g.members.map((m) =>
    m.slug === "jason-kwon"
      ? { ...m, talents: [{ tree_id: 355, points: 23 }] }
      : m,
  );
  await page.route(GUILD_PATTERN, (route) => json(route, { ...g, members: membersWithTalents }));
  await page.route(SHEET_PATTERN, (route) => json(route, character(new URL(route.request().url()).pathname.split("/").pop() ?? "")));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/wow-forever/topdeadcenter?tab=roster");

  // On phone, roster renders as cards (table is hidden).
  await expect(page.getByRole("table")).toBeHidden();
  const cards = page.getByRole("list", { name: "Guild members" }).locator("li");
  const jasonCard = cards.filter({ hasText: "Jason Kwon" });
  await expect(jasonCard.getByTestId("guild-member-spec")).toContainText("Affliction");

  // Cards for members without talent data don't have a visible spec.
  const bigSueCard = cards.filter({ hasText: "Big Sue" });
  await expect(bigSueCard.getByTestId("guild-member-spec")).toHaveCount(0);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("data age note appears next to members with blizzard_updated_at and is absent for those without", async ({ page }) => {
  const g = guild();
  // 3 hours ago in milliseconds
  const threeHoursAgo = new Date(Date.now() - 3 * 3_600_000).toISOString();
  const membersWithDataAge = g.members.map((m) =>
    m.slug === "jason-kwon" ? { ...m, blizzard_updated_at: threeHoursAgo } : m,
  );
  await page.route(GUILD_PATTERN, (route) => json(route, { ...g, members: membersWithDataAge }));
  await page.route(SHEET_PATTERN, (route) => json(route, character(new URL(route.request().url()).pathname.split("/").pop() ?? "")));
  await page.goto("/wow-forever/topdeadcenter?tab=roster");

  // Jason Kwon has blizzard_updated_at set: data age note visible.
  const jasonRow = page.getByRole("table").getByRole("row").filter({ hasText: "Jason Kwon" });
  await expect(jasonRow.getByText(/Blizzard data from/)).toBeVisible();
  await expect(jasonRow.getByText(/updates when they log out/)).toBeVisible();

  // Big Sue has no blizzard_updated_at: no data age note.
  const bigSueRow = page.getByRole("table").getByRole("row").filter({ hasText: "Big Sue" });
  await expect(bigSueRow.getByText(/Blizzard data from/)).toHaveCount(0);
});

test("375px phone: data age note appears in the card for members with blizzard_updated_at", async ({ page }) => {
  const g = guild();
  const threeHoursAgo = new Date(Date.now() - 3 * 3_600_000).toISOString();
  const membersWithDataAge = g.members.map((m) =>
    m.slug === "jason-kwon" ? { ...m, blizzard_updated_at: threeHoursAgo } : m,
  );
  await page.route(GUILD_PATTERN, (route) => json(route, { ...g, members: membersWithDataAge }));
  await page.route(SHEET_PATTERN, (route) => json(route, character(new URL(route.request().url()).pathname.split("/").pop() ?? "")));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/wow-forever/topdeadcenter?tab=roster");

  await expect(page.getByRole("table")).toBeHidden();
  const cards = page.getByRole("list", { name: "Guild members" }).locator("li");
  const jasonCard = cards.filter({ hasText: "Jason Kwon" });
  await expect(jasonCard.getByText(/Blizzard data from/)).toBeVisible();
  await expect(jasonCard.getByText(/updates when they log out/)).toBeVisible();

  const bigSueCard = cards.filter({ hasText: "Big Sue" });
  await expect(bigSueCard.getByText(/Blizzard data from/)).toHaveCount(0);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("refresh button explainer appears when can_refresh is true", async ({ page }) => {
  const g = guild();
  await page.route(GUILD_PATTERN, (route) => json(route, { ...g, can_refresh: true, refresh_available_at: null }));
  await page.route(SHEET_PATTERN, (route) => json(route, character(new URL(route.request().url()).pathname.split("/").pop() ?? "")));
  await page.goto("/wow-forever/topdeadcenter");

  await expect(page.getByText(/Refresh pulls Blizzard's latest copy, which only updates when a character logs out/)).toBeVisible();
});

test("recipe search: the recipe has icons and a hover tooltip, and opens in full on the Recipes page", async ({ page }) => {
  await stubAll(page);
  await page.route(RECIPES_PATTERN, (route) => json(route, recipeSearch("linen")));
  await page.goto("/wow-forever/topdeadcenter?tab=crafting&recipe=linen");
  const results = page.getByRole("list", { name: "Matching recipes" });
  const recipe = results.getByRole("link", { name: "Bolt of Linen Cloth" });
  await expect(recipe).toHaveAttribute("href", "/wow-forever/recipes?q=Bolt+of+Linen+Cloth&p=tailoring");
  // The recipe's icon, Tailoring's on its tag and the Warlock's beside the top crafter.
  await expect(results.getByTestId(/^game-icon/)).toHaveCount(3);

  await recipe.hover();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toContainText("Bolt of Linen Cloth");
  await expect(tooltip).toContainText("Tailoring");
  await expect(tooltip).toContainText("Materials");
  await expect(tooltip).toContainText("Linen Cloth");
  await recipe.click();
  await expect(page).toHaveURL(/\/wow-forever\/recipes\?q=Bolt\+of\+Linen\+Cloth&p=tailoring$/);
  const row = page.getByTestId("recipe-row").filter({ hasText: "Bolt of Linen Cloth" }).first();
  await expect(row.locator("details")).toHaveAttribute("open", "");
  await expect(row.getByRole("link", { name: /Tailoring leveling guide/i })).toBeVisible();
});

// ---------------------------------------------------------------------------
// Help each other tab
// ---------------------------------------------------------------------------

const HELP_PATTERN = (url: URL) => /\/wow\/guilds\/[^/]+\/help$/.test(url.pathname);

/**
 * A minimal /help response:
 *   - "enchanter" has Enchanting 100/300 and knows ability 4289 → spell 7418
 *     "Enchant Bracer - Inferior Stamina" (a Bracer enchant in enchanting.json)
 *   - "needy" wears an unenchanted WRIST item and an already-enchanted CHEST
 *
 * This should produce exactly one enchant match (WRIST only), no gear matches.
 */
function helpResponse() {
  return {
    members: [
      {
        slug: "enchanter",
        name: "Enchanter",
        surname: "",
        class_name: "Mage",
        level: 60,
        equipped: [],
        recipe_ability_ids: [4289], // → spell 7418 "Enchant Bracer - Inferior Stamina"
        professions: [{ profession_id: 333, name: "Enchanting", skill: 100, max_skill: 300 }],
      },
      {
        slug: "needy",
        name: "Needy",
        surname: "",
        class_name: "Warrior",
        level: 40,
        equipped: [
          {
            slot: "WRIST",
            item_id: 1001,
            name: "Linen Bracers",
            item_level: 10,
            inventory_type: "WRIST",
            enchantments: [],
          },
          {
            slot: "CHEST",
            item_id: 1002,
            name: "Linen Robe",
            item_level: 12,
            inventory_type: "CHEST",
            enchantments: ["Enchant Chest - Minor Stats"],
          },
        ],
        recipe_ability_ids: [],
        professions: [],
      },
    ],
  };
}

async function stubHelp(page: Page) {
  await stubAll(page);
  await page.route(HELP_PATTERN, (route) => json(route, helpResponse()));
}

test("help tab: never offers a Warlock a Strength enchant, but does a Warrior", async ({ page }) => {
  const gloves = { slot: "HANDS", item_id: 2001, name: "Prisoner Handwraps", item_level: 44, inventory_type: "HAND", enchantments: [] };
  const member = (slug: string, class_name: string, extra: object = {}) => ({
    slug, name: slug, surname: "", class_name, level: 45, equipped: [gloves], recipe_ability_ids: [], professions: [], professions_known: true, ...extra,
  });
  await stubAll(page);
  await page.route(HELP_PATTERN, (route) => json(route, {
    members: [
      member("Feranova", "Mage", {
        equipped: [],
        recipe_ability_ids: [7668], // → spell 13887 "Enchant Gloves - Strength" (+7 Strength)
        professions: [{ profession_id: 333, name: "Enchanting", skill: 225, max_skill: 225 }],
      }),
      member("Jason", "Warlock"),
      member("Tank", "Warrior"),
    ],
  }));
  await page.goto("/wow-forever/topdeadcenter?tab=help");

  const card = page.getByTestId("guild-match-card");
  await expect(card).toHaveCount(1, { timeout: 10_000 });
  await expect(card).toContainText("Tank");
  await expect(card).toContainText("Enchant Gloves - Strength");
  await expect(card).not.toContainText("Jason");
});

test("help tab: shows enchant matches, type chips filter, member picker filters, URL params preserved", async ({ page }) => {
  await stubHelp(page);
  await page.goto("/wow-forever/topdeadcenter?tab=help");

  // Tab is selected
  await expect(page.getByRole("tab", { name: "Help each other", exact: true })).toHaveAttribute("aria-selected", "true");

  // Wait for the match list (crafting files load lazily; give them 10 s)
  const matchList = page.getByTestId("help-match-list");
  await expect(matchList).toBeVisible({ timeout: 10_000 });
  await expectLabelsAboveControls(page);

  // The one enchant match is visible
  const card = page.getByTestId("guild-match-card");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Enchanting");
  await expect(card.getByRole("group", { name: "Best", exact: true })).toBeVisible();
  await expect(card.getByTestId("guild-match-no-second")).toHaveText("No other option");
  await expect(card).toContainText("Enchanter");
  await expect(card).toContainText("Needy");
  // WRIST slot was matched, CHEST (already enchanted) was not
  await expect(card).toContainText("Bracer");
  // Items and reagents carry their in-game icon and link to the item page
  await expect(card.getByRole("link", { name: "Linen Bracers" }).locator("img, [data-testid=game-icon-placeholder]")).toBeVisible();
  await expect(card.getByRole("list", { name: /^Reagents for/ }).getByRole("link").first().locator("img, [data-testid=game-icon-placeholder]")).toBeVisible();
  await expect(card.getByText("Enchant", { exact: true })).toBeVisible();
  // The enchant says what it does, on the card and in the hover tooltip
  await expect(card.getByTestId("guild-match-effect")).toHaveText("Permanently enchant bracers to increase the Stamina of the wearer by 2.");

  // Type chips are present
  const chips = page.getByTestId("help-type-chips");
  await expect(chips.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
  await expect(chips.getByRole("button", { name: "Enchants" })).toBeVisible();
  await expect(chips.getByRole("button", { name: "Gear upgrades" })).toBeVisible();

  // Filtering by "Enchants" keeps the match
  await chips.getByRole("button", { name: "Enchants" }).click();
  await expect(page).toHaveURL(/help_type=enchant/);
  await expect(page.getByTestId("guild-match-card")).toHaveCount(1);

  // Filtering by "Gear upgrades" shows the empty state
  await chips.getByRole("button", { name: "Gear upgrades" }).click();
  await expect(page).toHaveURL(/help_type=gear/);
  await expect(page.getByTestId("help-empty")).toBeVisible();

  // Back to All
  await chips.getByRole("button", { name: "All" }).click();
  await expect(page.getByTestId("guild-match-card")).toHaveCount(1);
});

test("help tab: an upgrade you can make yourself says so, with no guild mate", async ({ page }) => {
  await stubAll(page);
  await page.route(HELP_PATTERN, (route) => json(route, {
    members: [{
      slug: "tailor",
      name: "Tailor",
      surname: "",
      class_name: "Mage",
      level: 20,
      // Sash of Sorrow (+1 Intellect) vs Novice Arcanist's Sash, which they can sew themselves.
      equipped: [{ slot: "WAIST", item_id: 263402, name: "Sash of Sorrow", item_level: 11, inventory_type: "WAIST", enchantments: [] }],
      recipe_ability_ids: [55423], // → spell 1257368 "Novice Arcanist's Sash"
      professions: [{ profession_id: 197, name: "Tailoring", skill: 100, max_skill: 300 }],
    }],
  }));
  await page.goto("/wow-forever/topdeadcenter?tab=help");

  const card = page.getByTestId("guild-match-card");
  await expect(card).toHaveCount(1, { timeout: 10_000 });
  await expect(card.getByTestId("guild-match-self")).toContainText("can make this themselves");
  await expect(card).toContainText("Novice Arcanist's Sash");
  await expect(card.getByRole("link", { name: "Tailor" })).toHaveCount(1);
});

test("help tab: member picker filters to that member's matches, kept in URL", async ({ page }) => {
  await stubHelp(page);
  await page.goto("/wow-forever/topdeadcenter?tab=help");
  const matchList = page.getByTestId("help-match-list");
  await expect(matchList).toBeVisible({ timeout: 10_000 });

  const picker = page.getByTestId("help-for-picker");
  await expect(picker).toBeVisible();

  // Select "Needy" — the one beneficiary
  await picker.selectOption({ label: "Needy" });
  await expect(page).toHaveURL(/help_for=needy/);
  await expect(page.getByTestId("guild-match-card")).toHaveCount(1);

  // Select "Enchanter" — no one can help the enchanter (no gear upgrades either)
  await picker.selectOption({ label: "Enchanter" });
  await expect(page.getByTestId("help-empty")).toBeVisible();

  // Back to everyone
  await picker.selectOption({ value: "" });
  await expect(page.getByTestId("guild-match-card")).toHaveCount(1);
});

test("help tab: Level 60 only hides matches for members below the cap, kept in URL", async ({ page }) => {
  await stubHelp(page);
  await page.goto("/wow-forever/topdeadcenter?tab=help");
  await expect(page.getByTestId("guild-match-card")).toHaveCount(1, { timeout: 10_000 });

  const chip = page.getByTestId("help-level60-chip");
  await expect(chip).toHaveAttribute("aria-pressed", "false");

  // Needy is level 40, so with the chip on nothing is left.
  await chip.click();
  await expect(page).toHaveURL(/help_l60=1/);
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("help-empty")).toBeVisible();

  // Reload keeps it; turning it off brings the match back.
  await page.reload();
  await expect(page.getByTestId("help-level60-chip")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("help-level60-chip").click();
  await expect(page).not.toHaveURL(/help_l60=/);
  await expect(page.getByTestId("guild-match-card")).toHaveCount(1);
});

/** An enchanter who knows two bracer enchants for the Warrior: Greater Strength (+7, dear) and Strength (+5, cheap). */
function costCapResponse() {
  const body = helpResponse();
  body.members[0].recipe_ability_ids = [7680, 7522]; // → spells 13939 (Greater Strength), 13661 (Strength)
  return body;
}

const DREAM_DUST = 11176;
const LESSER_NETHER_ESSENCE = 11174;
const VISION_DUST = 11137;
const GOLD_COPPER = 10_000;

function pricesResponse(rows: [number, number][]) {
  return {
    region: "us", server: "pvp", faction: "alliance",
    source_updated_at: new Date().toISOString(), fetched_at: new Date().toISOString(),
    columns: ["item_id", "market_value", "min_buyout", "quantity", "listings", "name"],
    items: rows.map(([id, gold]) => [id, gold * GOLD_COPPER, gold * GOLD_COPPER, 50, 5, `item ${id}`]),
  };
}

const PRICES_PATTERN = (url: URL) => url.pathname.endsWith("/wow/prices");

test("help tab: each slot shows the best and 2nd best option, the 2nd one's materials behind a button", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await stubAll(page);
  await page.route(HELP_PATTERN, (route) => json(route, costCapResponse()));
  await page.route(PRICES_PATTERN, (route) => json(route, pricesResponse([[DREAM_DUST, 20], [LESSER_NETHER_ESSENCE, 40], [VISION_DUST, 10]])));
  await page.goto("/wow-forever/topdeadcenter?tab=help");

  const card = page.getByTestId("guild-match-card");
  await expect(card).toHaveCount(1, { timeout: 10_000 });
  await expect(card.getByTestId("guild-match-worn")).toContainText("Linen Bracers");
  await expect(card.getByRole("link", { name: "Linen Bracers" })).toHaveCount(1);
  const best = card.getByRole("group", { name: "Best", exact: true });
  const second = card.getByRole("group", { name: "2nd best", exact: true });
  await expect(best).toContainText("Enchant Bracer - Greater Strength");
  await expect(second).toContainText("Enchant Bracer - Strength");
  for (const row of [best, second]) {
    await expect(row.getByRole("link", { name: "Enchanter" })).toBeVisible();
    await expect(row.getByTestId("guild-match-cost")).toContainText("Est. cost:");
    await expect(row.getByTestId("guild-match-effect")).toContainText("Strength");
  }

  // The best row's materials are open; the 2nd's open and close with a thumb-sized button.
  await expect(best.getByRole("list", { name: /^Reagents for/ })).toBeVisible();
  await expect(second.getByRole("list", { name: /^Reagents for/ })).toHaveCount(0);
  const toggle = second.getByRole("button", { name: "Show materials" });
  expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await toggle.click();
  await expect(second.getByRole("list", { name: /^Reagents for/ })).toBeVisible();
  await expect(second.getByRole("button", { name: "Hide materials" })).toHaveAttribute("aria-expanded", "true");

  const fontSize = (row: typeof best) => row.evaluate((el) => getComputedStyle(el).fontSize);
  expect(await fontSize(second)).toBe(await fontSize(best));
  expect((await second.boundingBox())!.y).toBeGreaterThan((await best.boundingBox())!.y);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("help tab: Max cost picks the top two within the limit and says once what was skipped, kept in URL", async ({ page }) => {
  await stubAll(page);
  await page.route(HELP_PATTERN, (route) => json(route, costCapResponse()));
  // Greater Strength: 1 Dream Dust (20g) + 2 Lesser Nether Essence (40g each) = 100g. Strength: 1 Vision Dust = 10g.
  await page.route(PRICES_PATTERN, (route) => json(route, pricesResponse([[DREAM_DUST, 20], [LESSER_NETHER_ESSENCE, 40], [VISION_DUST, 10]])));
  await page.goto("/wow-forever/topdeadcenter?tab=help");

  const card = page.getByTestId("guild-match-card");
  await expect(card).toHaveCount(1, { timeout: 10_000 });
  await expect(page.getByTestId("guild-match-skipped-best")).toHaveCount(0);

  await page.getByTestId("help-max-cost-input").fill("50");
  await expect(page).toHaveURL(/help_max_gold=50/);
  const best = card.getByRole("group", { name: "Best within 50g" });
  await expect(best).toContainText("Enchant Bracer - Strength");
  await expect(card).not.toContainText("Greater Strength");
  await expect(card.getByTestId("guild-match-no-second")).toHaveText("No 2nd option within 50g");
  await expect(page.getByTestId("guild-match-skipped-best")).toHaveText("Top option costs ~100g, over your limit");

  // A limit both fit shows both, with nothing skipped.
  await page.getByTestId("help-max-cost-input").fill("100");
  await expect(card.getByRole("group", { name: "2nd within 100g" })).toContainText("Enchant Bracer - Strength");
  await expect(page.getByTestId("guild-match-skipped-best")).toHaveCount(0);

  // Reload keeps it; a limit nothing fits says so; Clear brings both back.
  await page.reload();
  await expect(page.getByTestId("help-max-cost-input")).toHaveValue("100");
  await page.getByTestId("help-max-cost-input").fill("5");
  await expect(page.getByTestId("help-empty")).toContainText("within your cost limit");
  await page.getByTestId("help-max-cost-clear").click();
  await expect(page).not.toHaveURL(/help_max_gold=/);
  await expect(card.getByRole("group", { name: "2nd best" })).toBeVisible();
});

test("help tab: Max cost counts options hidden for an unknown price", async ({ page }) => {
  await stubAll(page);
  await page.route(HELP_PATTERN, (route) => json(route, costCapResponse()));
  // Vision Dust has no price: Strength can't be checked against a limit.
  await page.route(PRICES_PATTERN, (route) => json(route, pricesResponse([[DREAM_DUST, 20], [LESSER_NETHER_ESSENCE, 40]])));
  await page.goto("/wow-forever/topdeadcenter?tab=help&help_max_gold=50");
  await expect(page.getByTestId("help-empty")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("help-max-cost-note")).toContainText("1 option was hidden because its price isn't known");
});

test("help tab: Max cost waits for prices (loading state), and says so when they fail", async ({ page }) => {
  await stubAll(page);
  await page.route(HELP_PATTERN, (route) => json(route, costCapResponse()));
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(PRICES_PATTERN, async (route) => {
    await held;
    await json(route, pricesResponse([[DREAM_DUST, 20], [LESSER_NETHER_ESSENCE, 40], [VISION_DUST, 10]]));
  });
  await page.goto("/wow-forever/topdeadcenter?tab=help&help_max_gold=50&help_by=enchanter");
  await expect(page.getByTestId("help-cards-skeleton")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("help-max-cost-note")).toContainText("Loading prices");
  await expect(page.getByTestId("help-made-by-summary")).toHaveCount(0);
  await expect(page.getByTestId("guild-match-card")).toHaveCount(0);
  release();
  await expect(page.getByTestId("guild-match-card")).toContainText("Enchant Bracer - Strength");
  await expect(page.getByTestId("help-made-by-summary")).toBeVisible();
});

test("help tab: Max cost says prices are unavailable when they fail to load", async ({ page }) => {
  await stubAll(page);
  await page.route(HELP_PATTERN, (route) => json(route, costCapResponse()));
  await page.route(PRICES_PATTERN, (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await page.goto("/wow-forever/topdeadcenter?tab=help&help_max_gold=50");
  await expect(page.getByTestId("help-max-cost-note")).toContainText("Prices are unavailable", { timeout: 15_000 });
  await expect(page.getByTestId("help-max-cost-unavailable")).toBeVisible();
  await expect(page.getByTestId("help-max-cost-retry")).toBeVisible();
  // The limit isn't applied, so the cards are the uncapped best.
  await expect(page.getByTestId("guild-match-card")).toContainText("Enchant Bracer - Greater Strength");
  await expect(page.getByTestId("guild-match-skipped-best")).toHaveCount(0);
});

test("help tab: a limit with Help for someone who needs nothing gives the normal empty text, not a cost message", async ({ page }) => {
  await stubAll(page);
  await page.route(HELP_PATTERN, (route) => json(route, costCapResponse()));
  await page.route(PRICES_PATTERN, (route) => json(route, pricesResponse([[DREAM_DUST, 20], [LESSER_NETHER_ESSENCE, 40], [VISION_DUST, 10]])));
  await page.goto("/wow-forever/topdeadcenter?tab=help&help_max_gold=50&help_for=enchanter");
  await expect(page.getByTestId("help-empty")).toHaveText("No matches for the current filter.", { timeout: 10_000 });
});

test("help tab: Made by lists everyone who could use what that member makes, kept in URL", async ({ page }) => {
  await stubHelp(page);
  await page.goto("/wow-forever/topdeadcenter?tab=help");
  await expect(page.getByTestId("help-match-list")).toBeVisible({ timeout: 10_000 });

  const madeBy = page.getByTestId("help-by-picker");
  // Only members with a profession can make anything.
  await expect(madeBy.locator("option")).toHaveText(["Anyone", "Enchanter"]);

  await madeBy.selectOption({ label: "Enchanter" });
  await expect(page).toHaveURL(/help_by=enchanter/);
  await expect(page.getByTestId("help-made-by-summary")).toHaveText("1 member could use something Enchanter makes. Showing only Enchanter's recipes.");
  const card = page.getByTestId("guild-match-card");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Needy");

  // Reload keeps the pick.
  await page.reload();
  await expect(page.getByTestId("help-by-picker")).toHaveValue("enchanter");
  await expect(page.getByTestId("guild-match-card")).toHaveCount(1);

  // Combined with Help for someone they can't help: the empty note, no summary.
  await page.getByTestId("help-for-picker").selectOption({ label: "Enchanter" });
  await expect(page.getByTestId("help-empty")).toBeVisible();
  await expect(page.getByTestId("help-made-by-summary")).toHaveCount(0);

  await page.getByTestId("help-for-picker").selectOption({ value: "" });
  await page.getByTestId("help-by-picker").selectOption({ value: "" });
  await expect(page).not.toHaveURL(/help_by=/);
  await expect(page.getByTestId("guild-match-card")).toHaveCount(1);
});

test("help tab: Made by someone nobody needs anything from says so", async ({ page }) => {
  await stubAll(page);
  const bracers = { slot: "WRIST", item_id: 1001, name: "Linen Bracers", item_level: 10, inventory_type: "WRIST", enchantments: ["Enchant Bracer - Minor Stamina"] };
  const body = helpResponse();
  body.members[1].equipped = [bracers];
  await page.route(HELP_PATTERN, (route) => json(route, body));
  await page.goto("/wow-forever/topdeadcenter?tab=help&help_by=enchanter");
  await expect(page.getByTestId("help-empty")).toHaveText("Nobody in the guild needs anything Enchanter can make right now.", { timeout: 10_000 });
});

test("help tab: a Stamina enchant is a small gain for a Balance druid in PvE and a full one in PvP, kept in URL", async ({ page }) => {
  await stubAll(page);
  const body = helpResponse();
  // A 31-point Balance druid: PvE weights rate Stamina far below spell power, PvP raises it. The bracers are
  // worn unenchanted, so PvE still offers it (operator, 2026-12-14), marked small.
  Object.assign(body.members[1], { class_name: "Druid", talents: [{ tree_id: 574, points: 31 }] });
  await page.route(HELP_PATTERN, (route) => json(route, body));
  await page.goto("/wow-forever/topdeadcenter?tab=help");

  const chips = page.getByTestId("help-mode-chips");
  await expect(chips.getByRole("button", { name: "PvE" })).toHaveAttribute("aria-pressed", "true", { timeout: 10_000 });
  await expect(page.getByTestId("help-weights-note")).toContainText("Classic stat weights");
  const card = page.getByTestId("guild-match-card");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Needy");
  await expect(card.getByTestId("guild-match-gain").first()).toContainText("Small: worth +");

  await chips.getByRole("button", { name: "PvP" }).click();
  await expect(page).toHaveURL(/help_mode=pvp/);
  await expect(page.getByTestId("help-weights-note")).toContainText("PvP scores are estimates");
  await expect(card).toHaveCount(1);
  await expect(card.getByTestId("guild-match-gain").first()).not.toContainText("Small");

  await page.reload();
  await expect(page.getByTestId("help-mode-chips").getByRole("button", { name: "PvP" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("guild-match-card")).toHaveCount(1);

  await page.getByTestId("help-mode-chips").getByRole("button", { name: "PvE" }).click();
  await expect(page).not.toHaveURL(/help_mode=/);
  await expect(card.getByTestId("guild-match-gain").first()).toContainText("Small: worth +");
});

test("help tab: a gear upgrade says what it's worth in the wearer's top stat, not a percent", async ({ page }) => {
  await stubAll(page);
  await page.route(HELP_PATTERN, (route) => json(route, {
    members: [
      {
        slug: "tailor", name: "Tailor", surname: "", class_name: "Warrior", level: 60, equipped: [],
        // → spell 7636, Green Woolen Robe (+3 Int, +3 spell power); it doesn't bind on pickup, so it can change hands.
        recipe_ability_ids: [4307],
        professions: [{ profession_id: 197, name: "Tailoring", skill: 100, max_skill: 300 }],
      },
      {
        slug: "arcane", name: "Arcane", surname: "", class_name: "Mage", level: 20, talents: [{ tree_id: 237, points: 15 }],
        equipped: [{ slot: "CHEST", item_id: 2957, name: "Journeyman's Vest", item_level: 11, inventory_type: "CHEST", enchantments: [] }],
        recipe_ability_ids: [], professions: [],
      },
    ],
  }));
  await page.goto("/wow-forever/topdeadcenter?tab=help&help_type=gear");

  const card = page.getByTestId("guild-match-card");
  await expect(card).toHaveCount(1, { timeout: 10_000 });
  await expect(card).toContainText("Green Woolen Robe");
  await expect(card).toContainText(/Worth \+\d+ Spell damage & healing/);
  await expect(card).not.toContainText("%");
  await expect(page.getByTestId("help-weights-note")).toContainText("what it's worth in the wearer's top stat");
});

test("help tab: skeleton while loading, then shows matches", async ({ page }) => {
  await stubAll(page);
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(HELP_PATTERN, async (route) => { await held; await json(route, helpResponse()); });

  await page.goto("/wow-forever/topdeadcenter?tab=help");
  await expect(page.getByTestId("guild-help-skeleton")).toBeVisible();
  release();
  await expect(page.getByTestId("guild-help-skeleton")).toHaveCount(0);
  await expect(page.getByTestId("help-match-list")).toBeVisible({ timeout: 10_000 });
});

test("help tab: 375px phone — tabs scroll, card renders without overflow, touch targets ≥44px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await stubHelp(page);
  await page.goto("/wow-forever/topdeadcenter?tab=help");
  await expect(page.getByTestId("help-match-list")).toBeVisible({ timeout: 10_000 });

  const card = page.getByTestId("guild-match-card").first();
  await expect(card).toBeVisible();

  // No horizontal overflow on the page
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(375);

  // Type chip touch targets are at least 44 px tall
  const chip = page.getByTestId("help-type-chips").getByRole("button").first();
  const chipBox = await chip.boundingBox();
  expect(chipBox?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);

  // The Max cost input is a full-width 44px target that fits the phone.
  const costBox = await page.getByTestId("help-max-cost-input").boundingBox();
  expect(costBox?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  expect((costBox?.x ?? 0) + (costBox?.width ?? 0)).toBeLessThanOrEqual(375);
});

test("Firsts: a big card per milestone with its holder and day, New for a week, what is up for grabs; stacked on a phone", async ({ page }) => {
  await stubAll(page);
  await page.goto("/wow-forever/topdeadcenter");
  // Home no longer carries them; the tab label has its own tab, right after Home.
  await expect(page.getByTestId("guild-firsts")).toHaveCount(0);
  await expect(page.getByRole("tab").nth(0)).toHaveText("Home");
  await expect(page.getByRole("tab").nth(1)).toHaveText(/^Firsts/);
  await page.getByRole("tab", { name: /^Firsts/ }).click();
  await expect(page).toHaveURL(/tab=firsts/);

  const firsts = page.getByTestId("guild-firsts");
  await expect(firsts.getByRole("heading", { name: "Firsts", level: 2 })).toBeVisible();

  const cards = firsts.getByTestId("guild-first");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText("Dungeon Delver");
  await expect(cards.nth(0)).toContainText("first to clear every dungeon");
  await expect(cards.nth(0)).toContainText("Big Sue");
  await expect(cards.nth(0)).toContainText("First seen");
  await expect(cards.nth(0)).toContainText("New");
  // The Race to 60 has no recorded day: no date, never "New".
  await expect(cards.nth(1)).toContainText("Race to 60");
  await expect(cards.nth(1)).not.toContainText("First seen");
  await expect(cards.nth(1)).not.toContainText("New");
  // Only the dungeon milestone is left to claim, and Big Sue has it: nothing up for grabs. Professions earn no first.
  await expect(firsts.getByRole("list", { name: "Not yet claimed" })).toHaveCount(0);
  await expect(firsts).not.toContainText("Max Alchemy");

  // The holder's name opens their character.
  await cards.nth(0).getByRole("link", { name: "Big Sue" }).click();
  await expect(page).toHaveURL(/\/wow-forever\/character\/big-sue$/);
});

test("Firsts are permanent titles: on the holder's roster card and in the Hall of Titles", async ({ page }) => {
  await stubAll(page);
  await page.goto("/wow-forever/topdeadcenter?tab=titles");
  const hall = page.getByRole("list", { name: "Titles and who holds them" });
  await expect(hall.locator("li").first()).toContainText("Dungeon Delver");
  await expect(hall.locator("li").first()).toContainText("Big Sue");
  await expect(hall.locator("li").first()).toContainText("first to clear every dungeon");
  await expect(hall).not.toContainText("Lake Lurker");
  await page.goto("/wow-forever/topdeadcenter?tab=roster");
  await expect(page.getByRole("table")).toContainText("Dungeon Delver");
});

test("1500px desktop: two roomy cards a row, titles and labels on one line, the text never squeezed", async ({ page }) => {
  await stubAll(page);
  await page.setViewportSize({ width: 1500, height: 900 });
  await page.goto("/wow-forever/topdeadcenter?tab=firsts");
  const cards = page.getByTestId("guild-firsts").getByTestId("guild-first");
  await expect(cards).toHaveCount(2);
  const [a, b] = await Promise.all([cards.nth(0).boundingBox(), cards.nth(1).boundingBox()]);
  // Two to a row at this width, side by side.
  expect(Math.abs((a?.y ?? 0) - (b?.y ?? 99))).toBeLessThan(2);
  expect(b?.x ?? 0).toBeGreaterThan((a?.x ?? 0) + (a?.width ?? 0) - 1);
  for (const card of [cards.nth(0), cards.nth(1)]) {
    const box = (await card.boundingBox())!;
    // One line each: the title (text-xl, ~28px line) and the "first to ..." label (~16px).
    const title = (await card.getByRole("heading", { level: 3 }).boundingBox())!;
    expect(title.height).toBeLessThan(36);
    const label = (await card.getByText(/^first to /).boundingBox())!;
    expect(label.height).toBeLessThan(24);
    // The text column is most of the card, not squeezed between an icon and a render.
    expect(title.width + 0).toBeLessThanOrEqual(box.width);
    const header = (await card.getByRole("heading", { level: 3 }).locator("xpath=../..").boundingBox())!;
    expect(header.width / box.width).toBeGreaterThan(0.6);
  }
  const flavor = (await cards.nth(0).locator("p.italic").boundingBox())!;
  expect(flavor.height).toBeLessThan(24);
});

test("375px phone: Firsts cards stack in one column, with 44px links and nothing overflowing", async ({ page }) => {
  await stubAll(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/wow-forever/topdeadcenter?tab=firsts");
  const cards = page.getByTestId("guild-firsts").getByTestId("guild-first");
  await expect(cards).toHaveCount(2);
  const [a, b] = await Promise.all([cards.nth(0).boundingBox(), cards.nth(1).boundingBox()]);
  expect(Math.abs((a?.x ?? 0) - (b?.x ?? 1))).toBeLessThan(2);
  expect(a?.width ?? 0).toBeGreaterThan(300);
  expect(b?.y ?? 0).toBeGreaterThan((a?.y ?? 0) + (a?.height ?? 0) - 1);
  const link = await cards.nth(0).getByRole("link", { name: "Big Sue" }).boundingBox();
  expect(link?.height ?? 0).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  // Titles stay on one line on a phone too.
  for (const i of [0, 1]) expect((await cards.nth(i).getByRole("heading", { level: 3 }).boundingBox())!.height).toBeLessThan(36);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

for (const [label, width, height] of [["375px phone", 375, 800], ["1280px desktop", 1280, 900]] as const) {
  test(`${label}: a long unlisted list scrolls inside its own box and nothing overflows sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const unlisted = Array.from({ length: 60 }, (_, i) => ({ name: `Recruit ${i}`, level: 1 + (i % 9), rank: 5 + (i % 2), reason: "no_profile" as const }));
    await page.route(GUILD_PATTERN, (route) => json(route, { ...guild(), roster_size: 63, unlisted_members: unlisted }));
    await page.route(SHEET_PATTERN, (route) => json(route, character(new URL(route.request().url()).pathname.split("/").pop() ?? "")));
    await page.goto("/wow-forever/topdeadcenter?tab=roster");

    await page.getByTestId("guild-unlisted").getByText("Who are they?").click();
    const box = page.getByTestId("guild-unlisted-scroll");
    await expect(box.getByRole("listitem")).toHaveCount(60);
    const sizes = await box.evaluate((el) => ({
      scrollH: el.scrollHeight, clientH: el.clientHeight, scrollW: el.scrollWidth, clientW: el.clientWidth,
    }));
    expect(sizes.scrollH).toBeGreaterThan(sizes.clientH);
    expect(sizes.scrollW).toBeLessThanOrEqual(sizes.clientW);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

/** Two level-60 characters (made up): a tailor with stored results, and a warrior the sim has none for. */
function simHelpResponse() {
  const worn = (slot: string, item_id: number, name: string, inventory_type: string) => (
    { slot, item_id, name, item_level: 11, inventory_type, enchantments: [] }
  );
  return {
    members: [
      {
        slug: "tailor", name: "Tailor", surname: "", class_name: "Mage", level: 60,
        equipped: [worn("WAIST", 263402, "Sash of Sorrow", "WAIST")],
        recipe_ability_ids: [55423, 55424], // → spells 1257368 and 1257369, the two Novice sashes
        professions: [{ profession_id: 197, name: "Tailoring", skill: 100, max_skill: 300 }],
        professions_known: true,
      },
      {
        slug: "bruiser", name: "Bruiser", surname: "", class_name: "Warrior", level: 60, equipped: [],
        recipe_ability_ids: [], professions: [], professions_known: true,
      },
    ],
  };
}

function simResults() {
  const at = "2026-12-14T06:00:00Z";
  const option = (candidate_id: number, name: string, verdict: string, gain: number, extra: object = {}) => ({
    kind: "item", candidate_id, name, crafters: ["tailor"], needs: null, verdict, iterations: 1000, computed_at: at,
    metrics: [{ id: "dps", outcome: "better", gain, comparisons: [{ measure: "dps", outcome: "better" }] }],
    not_counted: { gained: [], lost: [], assumptions: [], assumed: { gained: [], lost: [] } },
    ...extra,
  });
  return {
    members: [{
      slug: "tailor", mode: "dps", preset_id: "made-up", computed_at: at, metrics: [],
      not_counted: {
        worn: [], abilities: [],
        assumed: [{
          slot: "trinket1", source: "A Very Long Made Up Trinket Name Of The Endless Whispering Threads", kind: "Equip",
          text: "Chance on hit: a made-up effect.", reason: "No rate.", rule: "made-up",
          assumption: "assumed rate: 1 proc a minute (no source states one; a made-up rule with a long name to wrap)",
        }],
        crafts: [
          { slot: "waist", kind: "item", name: "Clanking Cord", item: 280308, crafters: ["tailor"] },
          { slot: "waist", kind: "item", name: "Gizmo Girdle", item: 280307, crafters: ["tailor"] },
        ],
        assumptions: ["No talent points are spent, so the talents are the Made-up Preset With A Long Name preset's."],
      },
      slots: [{
        slot: "waist", tried: 3, uncounted: ["A Sash With A Very Long Made Up Name Of The Endless Whispering Threads"],
        options: [
          option(253887, "Novice Ardent's Sash", "upgrade", 0.032, {
            not_counted: {
              gained: [{ slot: "waist", source: "Novice Ardent's Sash", kind: "Equip", text: "A made-up effect with a long description that has to wrap on a phone.", reason: "Not modelled." }],
              lost: [],
              assumptions: ["waist: the new item gets your made-up enchant again"],
              assumed: {
                gained: [{
                  slot: "waist", source: "Novice Ardent's Sash", kind: "Equip", text: "A made-up proc.", reason: "No rate.",
                  rule: "made-up", assumption: "assumed rate: 3 procs a minute (made-up source)",
                }],
                lost: [],
              },
            },
          }),
          option(253885, "Novice Arcanist's Sash", "upgrade", 0.011),
        ],
      }],
    }],
  };
}

test("help tab: a level-60 character is ranked by the simulation, at phone width; PvP isn't", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await stubAll(page);
  await page.route(HELP_PATTERN, (route) => json(route, simHelpResponse()));
  await page.route(SIM_PATTERN, (route) => json(route, simResults()));
  await page.goto("/wow-forever/topdeadcenter?tab=help");

  const card = page.getByTestId("guild-match-card");
  await expect(card).toHaveCount(1, { timeout: 10_000 });
  await expect(card.getByTestId("guild-match-simulated")).toHaveText("Simulated");
  await expect(card.getByTestId("guild-match-member-assumption")).toHaveText(
    "Assumes: No talent points are spent, so the talents are the Made-up Preset With A Long Name preset's.",
  );
  const best = card.getByRole("group", { name: "Best", exact: true });
  await expect(best).toContainText("Novice Ardent's Sash");
  await expect(best.getByTestId("guild-match-sim-gains")).toContainText("+3.2% DPS");
  await expect(best.getByTestId("guild-match-sim-assumption")).toContainText("Assumes: Waist: the new item");
  await expect(best.getByTestId("guild-match-sim-left-out")).toContainText("A made-up effect");
  await expect(best).toContainText("Simulated Dec 14");
  await expect(card.getByRole("group", { name: "2nd best", exact: true })).toContainText("+1.1% DPS");

  // What the numbers take for granted: named at once, the detail on request.
  const assumedToggle = best.getByRole("button", { name: "Rests on assumptions about Novice Ardent's Sash" });
  expect((await assumedToggle.boundingBox())?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  await assumedToggle.click();
  await expect(best).toContainText("Rate taken as 3 procs a minute (made-up source)");
  await card.getByRole("button", { name: /^Every number here also assumes/ }).click();
  await expect(card).toContainText("Rate taken as 1 proc a minute");
  const notCompared = card.getByTestId("guild-sim-not-compared");
  await expect(notCompared).toContainText("Clanking Cord");
  await expect(notCompared).toContainText("Gizmo Girdle");

  // Who isn't simulated, and what was judged with an effect missing: closed until asked for.
  const notes = page.getByTestId("help-sim-notes");
  const toggle = notes.getByRole("button", { name: "Notes on the simulation for 2 members" });
  expect((await toggle.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await toggle.click();
  await expect(notes).toContainText("Bruiser: quick picks. No simulation of their current gear yet");
  await expect(notes).toContainText("may be ranked too low: A Sash With A Very Long");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.getByRole("button", { name: "PvP", exact: true }).click();
  await expect(page.getByTestId("guild-match-simulated")).toHaveCount(0);
  await expect(page.getByTestId("help-sim-notes")).toHaveCount(0);
});

test("help tab: results that fail to load leave the quick picks, with a retry", async ({ page }) => {
  await stubHelp(page);
  await page.route(SIM_PATTERN, (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await page.goto("/wow-forever/topdeadcenter?tab=help");

  await expect(page.getByTestId("help-sim-error")).toContainText("Couldn't load simulation results", { timeout: 20_000 });
  await expect(page.getByTestId("guild-match-card")).toHaveCount(1);
});
