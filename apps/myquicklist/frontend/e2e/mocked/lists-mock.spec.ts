/**
 * No-backend E2E for Lists: tabs with open counts (Unsorted first while it has
 * notes, last once empty), Back and Forward between tabs, a debounced search
 * over every list, the empty states, a first-load error with Try again, the
 * skeleton matching the loaded layout, Load more, and 44px targets on a phone.
 * A checklist with only done notes says All done; Unsorted keeps its tab
 * place while it empties; counts are their own badge; the move menu lists in
 * the same order on Lists and Capture.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { PHONE_VIEWPORT } from "@platform/ui/test-support/constants/phoneViewport";
import { createGate } from "@platform/ui/test-support/gate";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import {
  ALL_DONE,
  ALL_SORTED,
  JUST_CAPTURED,
  SHOW_DONE,
  CLEAR_SEARCH,
  LISTS_LOAD_FAILED,
  LISTS_TABS,
  LOADING_LISTS,
  LOAD_MORE,
  NOTHING_HERE,
  NOTHING_HERE_BODY,
  SEARCH_ALL,
  TRY_AGAIN,
  moveMenu,
  noResults,
  tabText,
} from "./constants/quickListCopy";
import { APP_IDEAS, CAMPING, GROCERIES, SOFTWARE, UNSORTED, WATCH, entryOf } from "./fixtures/quickListFixtures";
import { stubQuickListApi } from "./fixtures/stubQuickListApi";

const MIN_TOUCH_PX = 44;

async function tabNames(page: Page): Promise<string[]> {
  const tabs = page.getByRole("tablist", { name: LISTS_TABS }).getByRole("tab");
  await expect(tabs).toHaveCount(6);
  return tabs.allTextContents();
}

async function expectTouchSized(locator: Locator) {
  await expect(locator.first()).toBeVisible();
  for (const target of await locator.all()) {
    const box = await target.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(MIN_TOUCH_PX);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(MIN_TOUCH_PX);
  }
}

test("tabs carry open counts and open on Unsorted while it holds notes", async ({ page }) => {
  await stubSignedInShell(page);
  await stubQuickListApi(page, {
    entries: [entryOf("stray thought", UNSORTED.id), entryOf("eggs", GROCERIES.id), entryOf("milk", GROCERIES.id, { done: true })],
  });
  await page.goto("/lists");

  expect(await tabNames(page)).toEqual([
    tabText("Unsorted", 1),
    tabText("Car camping ideas", 0),
    tabText("App ideas", 0),
    tabText("Software engineering solutions", 0),
    tabText("To watch and listen", 0),
    tabText("Groceries", 1),
  ]);
  await expect(page.getByRole("tab", { name: "Unsorted 1" })).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(new RegExp(`\\?list=${UNSORTED.id}$`));
  await expect(page.getByRole("tabpanel").getByText("stray thought")).toBeVisible();
});

test("an empty Unsorted goes last and the first list opens; Back and Forward move between tabs", async ({ page }) => {
  await stubSignedInShell(page);
  await stubQuickListApi(page, { entries: [entryOf("roof tent", CAMPING.id), entryOf("habit tracker", APP_IDEAS.id)] });
  await page.goto("/lists");

  expect((await tabNames(page)).at(-1)).toBe(tabText("Unsorted", 0));
  await expect(page.getByRole("tab", { name: "Car camping ideas 1" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("roof tent");

  await page.getByRole("tab", { name: "App ideas 1" }).click();
  await expect(page).toHaveURL(new RegExp(`list=${APP_IDEAS.id}`));
  await expect(page.getByRole("tabpanel")).toContainText("habit tracker");

  await page.goBack();
  await expect(page.getByRole("tab", { name: "Car camping ideas 1" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("roof tent");
  await page.goForward();
  await expect(page.getByRole("tab", { name: "App ideas 1" })).toHaveAttribute("aria-selected", "true");
});

test("search looks through every list, names each note's list, and says when nothing matches", async ({ page }) => {
  await stubSignedInShell(page);
  await stubQuickListApi(page, {
    entries: [entryOf("oat milk", GROCERIES.id), entryOf("milk crate shelf", CAMPING.id), entryOf("bread", GROCERIES.id)],
  });
  await page.goto(`/lists?list=${GROCERIES.id}`);
  const historyLength = await page.evaluate(() => window.history.length);

  const search = page.getByRole("searchbox", { name: SEARCH_ALL });
  await search.fill("milk");
  await expect(page).toHaveURL(/q=milk/);
  const results = page.getByRole("list", { name: "Results" });
  await expect(results.getByTestId("entry-row")).toHaveCount(2);
  await expect(results.getByRole("button", { name: moveMenu(GROCERIES.name) })).toBeVisible();
  await expect(results.getByRole("button", { name: moveMenu(CAMPING.name) })).toBeVisible();
  expect(await page.evaluate(() => window.history.length)).toBe(historyLength);

  await search.fill("kayak");
  await expect(page.getByText(noResults("kayak"))).toBeVisible();

  await page.getByRole("button", { name: CLEAR_SEARCH }).click();
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await expect(page).not.toHaveURL(/q=/);
  await expect(page.getByRole("tab", { name: "Groceries 2" })).toHaveAttribute("aria-selected", "true");
});

test("an empty list points to Capture, and an empty Unsorted says All sorted", async ({ page }) => {
  await stubSignedInShell(page);
  await stubQuickListApi(page, { entries: [entryOf("roof tent", CAMPING.id)] });

  await page.goto(`/lists?list=${UNSORTED.id}`);
  await expect(page.getByRole("heading", { name: ALL_SORTED })).toBeVisible();

  await page.getByRole("tab", { name: "Software engineering solutions 0" }).click();
  await expect(page.getByRole("heading", { name: NOTHING_HERE })).toBeVisible();
  await expect(page.getByText(NOTHING_HERE_BODY)).toBeVisible();
  await page.getByRole("button", { name: "Capture" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Capture", level: 1 })).toBeVisible();
});

test("when the lists don't load, Try again loads them", async ({ page }) => {
  await stubSignedInShell(page);
  await stubQuickListApi(page, { failListReads: 1, entries: [entryOf("roof tent", CAMPING.id)] });
  await page.goto("/lists");

  await expect(page.getByText(LISTS_LOAD_FAILED)).toBeVisible();
  await page.getByRole("button", { name: TRY_AGAIN }).click();
  await expect(page.getByRole("tab", { name: "Car camping ideas 1" })).toBeVisible();
  await expect(page.getByText(LISTS_LOAD_FAILED)).toHaveCount(0);
});

test("the skeleton has the loaded layout's tab strip and rows", async ({ page }) => {
  await stubSignedInShell(page);
  const hold = createGate();
  await stubQuickListApi(page, {
    holdListReads: hold,
    entries: Array.from({ length: 8 }, (_, index) => entryOf(`idea ${index + 1}`, APP_IDEAS.id)),
  });
  await page.goto(`/lists?list=${APP_IDEAS.id}`);

  const skeleton = page.getByRole("status", { name: LOADING_LISTS }).or(page.getByLabel(LOADING_LISTS));
  await expect(skeleton.first()).toBeVisible();
  await expect(page.getByTestId("lists-skeleton-tab")).toHaveCount(5);
  await expect(page.getByTestId("entry-row-skeleton")).toHaveCount(6);
  const skeletonStrip = await page.getByTestId("lists-skeleton-tabs").boundingBox();
  const skeletonFirstRow = await page.getByTestId("entry-row-skeleton").first().boundingBox();

  hold.release();
  const strip = page.getByRole("tablist", { name: LISTS_TABS });
  await expect(page.getByRole("tabpanel").getByTestId("entry-row").first()).toBeVisible();
  const loadedStrip = await strip.boundingBox();
  const loadedFirstRow = await page.getByRole("tabpanel").getByTestId("entry-row").first().boundingBox();
  expect(Math.abs((loadedStrip?.y ?? 0) - (skeletonStrip?.y ?? 0))).toBeLessThanOrEqual(2);
  expect(Math.abs((loadedStrip?.height ?? 0) - (skeletonStrip?.height ?? 0))).toBeLessThanOrEqual(2);
  expect(Math.abs((loadedFirstRow?.y ?? 0) - (skeletonFirstRow?.y ?? 0))).toBeLessThanOrEqual(4);
});

test("Load more brings the next page from the cursor", async ({ page }) => {
  await stubSignedInShell(page);
  await stubQuickListApi(page, {
    entries: Array.from({ length: 53 }, (_, index) => entryOf(`snippet ${index + 1}`, SOFTWARE.id)),
  });
  await page.goto(`/lists?list=${SOFTWARE.id}`);

  const rows = page.getByRole("tabpanel").getByTestId("entry-row");
  await expect(rows).toHaveCount(50);
  await page.getByRole("button", { name: LOAD_MORE }).click();
  await expect(rows).toHaveCount(53);
  await expect(page.getByRole("button", { name: LOAD_MORE })).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({ viewport: PHONE_VIEWPORT });

  test("tabs scroll sideways and every control is 44px", async ({ page }) => {
    await stubSignedInShell(page);
    await stubQuickListApi(page, {
      entries: [entryOf("eggs", GROCERIES.id), entryOf("podcast pick", WATCH.id)],
    });
    await page.goto(`/lists?list=${GROCERIES.id}`);

    const strip = page.getByRole("tablist", { name: LISTS_TABS });
    const scrolls = await strip.evaluate((element) => element.scrollWidth > element.clientWidth);
    expect(scrolls).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expectTouchSized(strip.getByRole("tab"));
    await expectTouchSized(page.getByTestId("entry-chip"));
    await expectTouchSized(page.locator("label").filter({ has: page.getByRole("checkbox") }));
    await expectTouchSized(page.getByRole("searchbox", { name: SEARCH_ALL }));

    await page.getByRole("tab", { name: "To watch and listen 1" }).click();
    await expectTouchSized(page.getByTestId("consume-tag"));
  });
});

test("a checklist with everything done says All done, and Show done lists them", async ({ page }) => {
  await stubSignedInShell(page);
  await stubQuickListApi(page, { entries: [entryOf("eggs", GROCERIES.id, { done: true })] });
  await page.goto(`/lists?list=${GROCERIES.id}`);

  await expect(page.getByRole("heading", { name: ALL_DONE })).toBeVisible();
  await expect(page.getByRole("button", { name: SHOW_DONE })).toHaveCount(1);
  await page.getByRole("button", { name: SHOW_DONE }).click();
  await expect(page.getByRole("list", { name: "Done" }).getByTestId("entry-row")).toHaveText(/eggs/);
});

test("Unsorted keeps its tab place as it empties, and each count is its own badge", async ({ page }) => {
  await stubSignedInShell(page);
  const loose = entryOf("loose note", UNSORTED.id);
  await stubQuickListApi(page, { entries: [loose, entryOf("roof tent", CAMPING.id)] });
  await page.goto(`/lists?list=${UNSORTED.id}`);

  const before = await tabNames(page);
  expect(before[0]).toBe(tabText("Unsorted", 1));
  const unsortedTab = page.getByRole("tab", { name: "Unsorted 1" });
  await expect(unsortedTab.getByTestId("tab-badge")).toHaveText("1 open");

  await page.getByRole("tabpanel").getByRole("button", { name: moveMenu("Unsorted") }).click();
  await page.getByRole("menuitemradio", { name: APP_IDEAS.name }).click();
  await expect(page.getByRole("tab", { name: "Unsorted 0" })).toBeVisible();
  expect((await tabNames(page))[0]).toBe(tabText("Unsorted", 0));

  await page.reload();
  await expect(page.getByRole("tab", { name: "Unsorted 0" })).toBeVisible();
  expect((await tabNames(page)).at(-1)).toBe(tabText("Unsorted", 0));
});

test("the move menu lists in the same order on Lists and on Capture", async ({ page }) => {
  await stubSignedInShell(page);
  await stubQuickListApi(page, { entries: [entryOf("tarp", CAMPING.id), entryOf("loose", UNSORTED.id)] });

  await page.goto(`/lists?list=${CAMPING.id}`);
  await page.getByRole("tabpanel").getByRole("button", { name: moveMenu(CAMPING.name) }).click();
  const onLists = await page.getByRole("menuitemradio").allTextContents();
  await page.keyboard.press("Escape");

  await page.goto("/");
  await page
    .getByRole("list", { name: JUST_CAPTURED })
    .getByTestId("entry-row")
    .filter({ hasText: "tarp" })
    .getByRole("button", { name: moveMenu(CAMPING.name) })
    .click();
  const onCapture = await page.getByRole("menuitemradio").allTextContents();
  expect(onLists).toEqual(onCapture);
  expect(onLists).toEqual(["Unsorted", CAMPING.name, APP_IDEAS.name, SOFTWARE.name, WATCH.name, GROCERIES.name]);
});
