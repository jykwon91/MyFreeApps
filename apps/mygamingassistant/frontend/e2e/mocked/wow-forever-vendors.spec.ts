/**
 * WoW Forever vendors — the gear worth buying for the player's class, side and level (the other
 * side's vendors hidden), price, standing, place and directions, the selected character's upgrades,
 * weaker items on request, the PvP rank panel, the phone layout and the loading skeleton.
 *
 * Stubbed: `/wow/characters/<slug>`.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-vendors
 */
import type { Page, Route } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { MIN_TOUCH_TARGET } from "@platform/ui/test-support/constants/minTouchTarget";

const VENDORS = "/wow-forever/vendors";
const PLAYER_KEY = "mga.wowForever.worldMap.player.v1";

function setPlayer(page: Page, faction: "A" | "H", classId: string, level = 40, characterSlug: string | null = null) {
  return page.addInitScript(
    ([key, value]) => {
      if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, value);
    },
    [PLAYER_KEY, JSON.stringify({ faction, classId, zoneId: null, level, position: null, characterSlug })] as const,
  );
}

function items(page: Page) {
  return page.getByTestId("vendor-item");
}

async function noSideways(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function countShown(page: Page): Promise<number> {
  await expect(page.getByTestId("vendor-count")).toBeVisible();
  return items(page).count();
}

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
});

test("an Alliance warlock sees priced items with their vendor, place and standing, and no Horde vendor", async ({ page }) => {
  await setPlayer(page, "A", "warlock");
  await page.goto(VENDORS);
  await expect(page.getByRole("heading", { level: 1, name: "Vendors" })).toBeVisible();
  await expect(page).toHaveTitle(/Vendors/);
  await expect(page.getByTestId("vendor-api-check")).toContainText("match Blizzard's item API (build 1.");

  const reputation = page.getByTestId("vendor-section-reputation");
  await expect(reputation.getByTestId("vendor-standing").first()).toContainText("with");
  await expect(reputation.getByTestId("vendor-price").first()).toHaveText(/\d+[gsc]/);
  await expect(reputation.getByTestId("vendor-why").first()).toBeVisible();
  const vendor = reputation.getByTestId("vendor-line").first();
  await expect(vendor.getByRole("link", { name: /^Directions to / })).toHaveAttribute("href", /\/wow-forever\/map\?to=/);
  await expect(page.getByTestId("vendor-line").filter({ hasText: "Horde" })).toHaveCount(0);
  await expect(items(page).first().getByRole("link").first()).toHaveAttribute("href", /\/wow-forever\/items\/\d+/);
});

test("changing class and side changes what is listed", async ({ page }) => {
  await setPlayer(page, "A", "warlock");
  await page.goto(VENDORS);
  await countShown(page);
  const warlock = await items(page).evaluateAll((rows) => rows.map((r) => r.getAttribute("data-item-id")).join());

  await page.getByRole("combobox").selectOption("warrior");
  await expect.poll(() => items(page).evaluateAll((rows) => rows.map((r) => r.getAttribute("data-item-id")).join())).not.toBe(warlock);

  await page.getByRole("radio", { name: "Horde" }).click();
  await expect(page.getByTestId("vendor-line").filter({ hasText: "Horde" }).first()).toBeVisible();
  await expect(page.getByTestId("vendor-line").filter({ hasText: "Alliance" })).toHaveCount(0);
});

test("weaker items are listed on request, and the choice lives in the URL", async ({ page }) => {
  await setPlayer(page, "A", "warlock");
  await page.goto(VENDORS);
  const worthIt = await countShown(page);
  await expect(page.getByTestId("vendor-count")).toContainText("not listed");

  const weaker = page.getByRole("checkbox", { name: /weaker items/ });
  // Its state comes from the URL, which the router commits a moment after the click.
  await weaker.click();
  await expect(weaker).toBeChecked();
  await expect(page).toHaveURL(/all=1/);
  await expect.poll(() => items(page).count()).toBeGreaterThan(worthIt);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: /weaker items/ })).toBeChecked();
});

test("the selected character's gear is what items are compared with", async ({ page }) => {
  await page.route(
    (url) => /\/wow\/characters\/[^/]+$/.test(url.pathname),
    (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          slug: "test-lock", name: "Test", surname: "Lock", level: 40, race: "Gnome", class_id: 9, class_name: "Warlock",
          gender: "Female", faction: "alliance", guild: null, guild_slug: null, ruleset: "PvP", equipped_item_level: 30,
          last_login: new Date().toISOString(), has_render: false, stats: null, talents: null, professions: null,
          items: [{ slot: "HEAD", item_id: 999999, name: "Old Hat", quality: "common", item_level: 1, inventory_type: "HEAD", weapon: null, stats: [] }],
        }),
      }),
  );
  await setPlayer(page, "A", "warlock", 40, "test-lock");
  await page.goto(VENDORS);
  await expect(page.getByTestId("vendor-comparing")).toContainText("Compared with what Test Lock is wearing");
  // Every other slot is empty on this character.
  await expect(items(page).getByTestId("vendor-why").filter({ hasText: "you have nothing there" }).first()).toBeVisible();
});

test("the PvP panel gives Blizzard's rank rewards and Classic's quartermaster hall for your side", async ({ page }) => {
  await setPlayer(page, "H", "warlock");
  await page.goto(VENDORS);
  const pvp = page.getByTestId("vendor-pvp");
  await expect(pvp).toContainText("Rank 14");
  await expect(pvp).toContainText("isn't published");
  await expect(pvp.getByTestId("vendor-pvp-hall")).toContainText("Hall of Legends");
  await expect(pvp.getByTestId("vendor-pvp-hall")).not.toContainText("Champions' Hall");
});

test.describe("at 375px", () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test("the page fits a phone with 44px controls and no sideways scroll", async ({ page }) => {
    await setPlayer(page, "A", "warlock");
    await page.goto(VENDORS);
    await expect(items(page).first()).toBeVisible();
    expect(await noSideways(page)).toBeLessThanOrEqual(0);
    const controls = [
      page.getByRole("combobox"),
      page.getByLabel("Your level"),
      page.getByRole("radio", { name: "Horde" }),
      page.getByRole("link", { name: /^Directions to / }).first(),
      page.locator("label", { hasText: "weaker items" }),
    ];
    for (const control of controls) {
      const box = await control.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    }
  });
});

test("the skeleton mirrors the vendor cards while the data loads, then the list replaces it", async ({ page }) => {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/data\/vendors\/.*\.json/, async (route) => {
    await gate;
    await route.continue();
  });
  await setPlayer(page, "A", "warlock");
  await page.goto(VENDORS);
  const skeleton = page.getByTestId("vendors-skeleton");
  await expect(skeleton).toBeVisible();
  await expect(skeleton).toHaveAttribute("aria-busy", "true");
  await expect(skeleton.getByTestId("vendors-skeleton-card")).toHaveCount(3);
  release();
  await expect(skeleton).toHaveCount(0);
  await expect(page.getByTestId("vendor-card").first()).toBeVisible();
});
