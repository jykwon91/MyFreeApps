/**
 * WoW Forever MGA Dungeon Quests download with your own BiS lists: a list made
 * on Best gear → My lists is ticked on the Dungeons page's addon card and packed
 * into the zip's BisLists.lua; the card says when a packed list has changed, and
 * how to make one when there are none.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts wow-forever-dungeon-quests-bis
 */
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { MIN_TOUCH_TARGET } from "@platform/ui/test-support/constants/minTouchTarget";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { toast } from "@platform/ui/test-support/toast";
import { BIS_LISTS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/bisLists/bisListConfig";
import { PACKED_BIS_LISTS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/dungeonQuestsAddon/bisAddonConfig";

const LIST_NAME = "E2E Warlock pre-raid";
const ADDON_CARD = "/wow-forever/dungeons?addon=open";
const PHONE = { width: 375, height: 812 };

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
});

/** Saves these as this browser's lists and last packed snapshot, before the page loads. */
async function seed(page: Page, lists: object[], packed: object | null): Promise<void> {
  await page.addInitScript(
    ([listsKey, listsValue, packedKey, packedValue]) => {
      window.localStorage.setItem(listsKey, listsValue);
      if (packedValue !== "null") window.localStorage.setItem(packedKey, packedValue);
    },
    [BIS_LISTS_STORAGE_KEY, JSON.stringify({ lists }), PACKED_BIS_LISTS_STORAGE_KEY, JSON.stringify(packed)],
  );
}

const LEVELING = { id: "lv", name: "Leveling warlock", classId: "warlock", specId: "affliction", phase: "leveling", items: { head: 14111 }, obtained: [], updatedAt: 200 };
const RAID = { id: "raid", name: "Mage raid", classId: "mage", specId: "fire", phase: "raid", items: { two_hand: 13353 }, obtained: [], updatedAt: 200 };
const EMPTY = { id: "empty", name: "Empty draft", classId: "mage", specId: "fire", phase: "preraid", items: {}, obtained: [], updatedAt: 200 };

test("a list made on My lists is ticked on the addon card and packed into the download's BisLists.lua", async ({ page }) => {
  await page.goto("/wow-forever/gear");
  await page.getByRole("radio", { name: "My lists" }).click();
  const form = page.getByTestId("bis-list-create");
  await form.getByRole("textbox", { name: "List name" }).fill(LIST_NAME);
  await form.getByRole("radio", { name: "Empty" }).click();
  await form.getByRole("button", { name: "Create list" }).click();
  const head = page.locator('[data-testid="bis-slot-row"][data-slot="head"]');
  await head.getByRole("button", { name: "Pick an item for Head" }).click();
  await head.getByRole("combobox", { name: "Item name" }).fill("felcloth hood");
  await head.getByRole("option", { name: /Felcloth Hood/ }).click();
  await expect(head.getByRole("link", { name: "Felcloth Hood" })).toBeVisible();

  await page.getByTestId("bis-lists-addon-link").click();
  await expect(page).toHaveURL(/\/wow-forever\/dungeons\?addon=open#dungeon-quests-addon$/);
  const card = page.getByTestId("dungeon-quests-addon");
  await expect(card.getByRole("checkbox", { name: new RegExp(LIST_NAME) })).toBeChecked();
  await expect(card.getByTestId("dungeon-quests-bis-stale")).toHaveCount(0);

  const button = card.getByTestId("dungeon-quests-addon-download");
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const lua = strFromU8(unzipSync(readFileSync(await download.path()))["MGADungeonQuests/BisLists.lua"]);
  expect(lua).toMatch(/packed = "\d{1,2} [A-Z][a-z]{2} \d{4}",/);
  expect(lua).toContain(`{name = "${LIST_NAME}", `);
  expect(lua).toContain('tag = "pre-raid BiS", rank = 2');
  expect(lua).toContain('{id = 14111, name = "Felcloth Hood", slot = "Head", group = "head", alliance = {place = "Tailoring", ');
  await expect(toast(page, "MGA Dungeon Quests is downloading with 1 BiS list. Unzip it into your AddOns folder.")).toBeVisible();
  await expect(button).toBeEnabled();

  // The snapshot survives a reload: nothing has changed since, so there's no stale note.
  await page.reload();
  await expect(page.getByTestId("dungeon-quests-addon").getByRole("checkbox", { name: new RegExp(LIST_NAME) })).toBeChecked();
  await expect(page.getByTestId("dungeon-quests-bis-stale")).toHaveCount(0);
});

test("leveling lists start unticked, empty lists can't be ticked, and a list changed since the last download says so", async ({ page }) => {
  await seed(page, [LEVELING, RAID, EMPTY], { packedAt: Date.UTC(2026, 11, 1, 12), lists: { raid: 100 } });
  await page.goto(ADDON_CARD);
  const card = page.getByTestId("dungeon-quests-addon");
  const leveling = card.getByRole("checkbox", { name: /Leveling warlock/ });
  const raid = card.getByRole("checkbox", { name: /Mage raid/ });
  // The raid list was packed last time, so it's the one ticked.
  await expect(raid).toBeChecked();
  await expect(leveling).not.toBeChecked();
  await expect(card.getByRole("checkbox", { name: /Empty draft/ })).toBeDisabled();
  await expect(card.getByTestId("dungeon-quests-bis-list").filter({ hasText: "Mage raid" })).toContainText("Fire Mage · Raid · 1 item · changed");
  await expect(card.getByTestId("dungeon-quests-bis-stale")).toContainText("(1 Dec 2026)");

  await raid.uncheck();
  await expect(card.getByRole("status").filter({ hasText: "No lists ticked" })).toBeVisible();
  await leveling.check();
  const [download] = await Promise.all([page.waitForEvent("download"), card.getByTestId("dungeon-quests-addon-download").click()]);
  const lua = strFromU8(unzipSync(readFileSync(await download.path()))["MGADungeonQuests/BisLists.lua"]);
  expect(lua).toContain('{name = "Leveling warlock", class = "warlock", className = "Warlock", spec = "affliction", tag = "leveling list", rank = 1');
  expect(lua).not.toContain("Mage raid");
  await expect(card.getByTestId("dungeon-quests-bis-stale")).toHaveCount(0);
});

test("with no lists the card says where to make one and has nothing to tick", async ({ page }) => {
  await page.goto(ADDON_CARD);
  const card = page.getByTestId("dungeon-quests-addon");
  const hint = card.getByTestId("dungeon-quests-bis-none");
  await expect(hint).toContainText("Make a BiS list on Best gear → My lists");
  await expect(hint.getByRole("link", { name: "Best gear → My lists" })).toHaveAttribute("href", "/wow-forever/gear?view=mine");
  await expect(card.getByRole("checkbox")).toHaveCount(0);
});

test("on a phone the list picker fits the screen and each row is a full touch target", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seed(page, [LEVELING, RAID, EMPTY], null);
  await page.goto(ADDON_CARD);
  const rows = page.getByTestId("dungeon-quests-bis-list");
  await expect(rows).toHaveCount(3);
  for (const box of await rows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) {
    expect(box).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
