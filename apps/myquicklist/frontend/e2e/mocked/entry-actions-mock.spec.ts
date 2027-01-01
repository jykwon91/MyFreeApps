/**
 * No-backend E2E for what a note's chip menu and controls do: move it (and
 * put it back with a toast when the server refuses), close on Escape with
 * focus back on the chip (and on an outside click), delete after a confirm,
 * tick a checklist item done, tag a watch-and-listen note, and say where a
 * note went, with focus on the next row (else the previous, else the heading)
 * when it leaves the list on screen.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import { toast } from "@platform/ui/test-support/toast";
import {
  ADD_TAG,
  DELETE_CONFIRM,
  DELETE_ITEM,
  DELETE_TITLE,
  DELETED,
  JUST_CAPTURED,
  LISTS_HEADING,
  MOVE_FAILED,
  movedTo,
  SHOW_DONE,
  doneBox,
  moveMenu,
  tagMenu,
} from "./constants/quickListCopy";
import { APP_IDEAS, GROCERIES, SOFTWARE, WATCH, entryOf } from "./fixtures/quickListFixtures";
import { stubQuickListApi } from "./fixtures/stubQuickListApi";

test("the chip's menu moves a note to another list", async ({ page }) => {
  await stubSignedInShell(page);
  const note = entryOf("rust borrow checker trick", APP_IDEAS.id);
  const api = await stubQuickListApi(page, { entries: [note] });
  await page.goto("/");

  const row = page.getByRole("list", { name: JUST_CAPTURED }).getByTestId("entry-row");
  await row.getByRole("button", { name: moveMenu(APP_IDEAS.name) }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitemradio", { name: APP_IDEAS.name })).toHaveAttribute("aria-checked", "true");
  await expect(menu.getByRole("menuitem", { name: DELETE_ITEM })).toBeVisible();
  await menu.getByRole("menuitemradio", { name: SOFTWARE.name }).click();

  await expect(row.getByTestId("entry-chip")).toHaveText(SOFTWARE.name);
  expect(api.writes).toEqual([{ method: "PATCH", path: `/entries/${note.id}`, body: { list_id: SOFTWARE.id } }]);
  expect(api.entries()[0]?.list_id).toBe(SOFTWARE.id);
});

test("a move the server refuses goes back, with a toast", async ({ page }) => {
  await stubSignedInShell(page);
  const note = entryOf("headlamp batteries", APP_IDEAS.id);
  const api = await stubQuickListApi(page, { entries: [note], failUpdates: 1 });
  await page.goto("/");

  const row = page.getByRole("list", { name: JUST_CAPTURED }).getByTestId("entry-row");
  await row.getByRole("button", { name: moveMenu(APP_IDEAS.name) }).click();
  await page.getByRole("menuitemradio", { name: GROCERIES.name }).click();

  await expect(toast(page, MOVE_FAILED)).toBeVisible();
  await expect(row.getByTestId("entry-chip")).toHaveText(APP_IDEAS.name);
  expect(api.entries()[0]?.list_id).toBe(APP_IDEAS.id);
});

test("Escape closes the menu and puts focus back on the chip", async ({ page }) => {
  await stubSignedInShell(page);
  await stubQuickListApi(page, { entries: [entryOf("try the new ramen place", APP_IDEAS.id)] });
  await page.goto("/");

  const chip = page.getByRole("button", { name: moveMenu(APP_IDEAS.name) });
  await chip.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(chip).toBeFocused();
});

test("Delete… asks first, then removes the note", async ({ page }) => {
  await stubSignedInShell(page);
  const note = entryOf("old reminder", APP_IDEAS.id);
  const api = await stubQuickListApi(page, { entries: [note] });
  await page.goto("/");

  await page.getByRole("button", { name: moveMenu(APP_IDEAS.name) }).click();
  await page.getByRole("menuitem", { name: DELETE_ITEM }).click();
  const dialog = page.getByRole("alertdialog", { name: DELETE_TITLE }).or(page.getByRole("dialog", { name: DELETE_TITLE }));
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: DELETE_CONFIRM }).click();

  await expect(page.getByText("old reminder")).toHaveCount(0);
  expect(api.writes).toEqual([{ method: "DELETE", path: `/entries/${note.id}`, body: null }]);
  expect(api.entries()).toEqual([]);
});

test("ticking a checklist note done strikes it through, lowers the count, and files it behind Show done", async ({ page }) => {
  await stubSignedInShell(page);
  const milk = entryOf("oat milk", GROCERIES.id);
  const api = await stubQuickListApi(page, { entries: [milk, entryOf("eggs", GROCERIES.id)] });
  await page.goto(`/lists?list=${GROCERIES.id}`);

  const tabs = page.getByRole("tablist", { name: "Your lists" });
  await expect(tabs.getByRole("tab", { name: `${GROCERIES.name} 2` })).toHaveAttribute("aria-selected", "true");
  const panel = page.getByRole("tabpanel");
  const box = panel.getByRole("list", { name: GROCERIES.name }).getByRole("checkbox", { name: doneBox("oat milk") });
  await box.click();

  await expect(box).toBeChecked();
  await expect(box).toBeFocused();
  await expect(panel.getByRole("list", { name: GROCERIES.name }).getByText("oat milk")).toHaveClass(/line-through/);
  await expect(tabs.getByRole("tab", { name: `${GROCERIES.name} 1` })).toBeVisible();
  expect(api.writes).toEqual([{ method: "PATCH", path: `/entries/${milk.id}`, body: { done: true } }]);

  await panel.getByRole("button", { name: SHOW_DONE }).click();
  const done = panel.getByRole("list", { name: "Done" });
  await expect(done.getByRole("checkbox", { name: doneBox("oat milk") })).toBeChecked();
});

test("a watch-and-listen note takes a tag from its picker", async ({ page }) => {
  await stubSignedInShell(page);
  const episode = entryOf("Hard Fork episode on agents", WATCH.id);
  const api = await stubQuickListApi(page, { entries: [episode] });
  await page.goto(`/lists?list=${WATCH.id}`);

  const tag = page.getByRole("button", { name: tagMenu(ADD_TAG) });
  await tag.click();
  await page.getByRole("menuitemradio", { name: "Podcast" }).click();

  await expect(page.getByRole("button", { name: tagMenu("Podcast") })).toBeVisible();
  expect(api.writes).toEqual([{ method: "PATCH", path: `/entries/${episode.id}`, body: { consume_tag: "podcast" } }]);
  expect(api.entries()[0]?.consume_tag).toBe("podcast");
});

// Radix blocks pointer events outside an open menu, so the click lands on a screen point, as a finger would.
const OUTSIDE_POINT = { x: 4, y: 4 };

test("an outside click closes the menu", async ({ page }) => {
  await stubSignedInShell(page);
  await stubQuickListApi(page, { entries: [entryOf("try the new ramen place", APP_IDEAS.id)] });
  await page.goto("/");

  await page.getByRole("button", { name: moveMenu(APP_IDEAS.name) }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.mouse.click(OUTSIDE_POINT.x, OUTSIDE_POINT.y);
  await expect(page.getByRole("menu")).toHaveCount(0);
});

function listRows(page: Page) {
  return page.getByRole("tabpanel").getByTestId("entry-row");
}

async function openList(page: Page, listId: string) {
  await page.goto(`/lists?list=${listId}`);
  await expect(listRows(page).first()).toBeVisible();
}

test("moving a note off the list says where it went and focuses the next row's chip", async ({ page }) => {
  await stubSignedInShell(page);
  const first = entryOf("first idea", APP_IDEAS.id);
  const second = entryOf("second idea", APP_IDEAS.id);
  const third = entryOf("third idea", APP_IDEAS.id);
  await stubQuickListApi(page, { entries: [first, second, third] });
  await openList(page, APP_IDEAS.id);

  await listRows(page).filter({ hasText: "second idea" }).getByRole("button", { name: moveMenu(APP_IDEAS.name) }).click();
  await page.getByRole("menuitemradio", { name: GROCERIES.name }).click();

  await expect(listRows(page)).toHaveCount(2);
  await expect(toast(page, movedTo(GROCERIES.name))).toBeVisible();
  await expect(page.getByTestId("page-status")).toHaveText(movedTo(GROCERIES.name));
  await expect(listRows(page).filter({ hasText: "third idea" }).getByTestId("entry-chip")).toBeFocused();
});

test("deleting the last row focuses the one before it, and an emptied list focuses the heading", async ({ page }) => {
  await stubSignedInShell(page);
  await stubQuickListApi(page, { entries: [entryOf("keep", APP_IDEAS.id), entryOf("drop", APP_IDEAS.id)] });
  await openList(page, APP_IDEAS.id);

  const dialog = page.getByRole("alertdialog", { name: DELETE_TITLE }).or(page.getByRole("dialog", { name: DELETE_TITLE }));
  await listRows(page).filter({ hasText: "drop" }).getByRole("button", { name: moveMenu(APP_IDEAS.name) }).click();
  await page.getByRole("menuitem", { name: DELETE_ITEM }).click();
  await dialog.getByRole("button", { name: DELETE_CONFIRM }).click();
  await expect(listRows(page)).toHaveCount(1);
  await expect(toast(page, DELETED)).toBeVisible();
  await expect(page.getByTestId("page-status")).toHaveText(DELETED);
  await expect(listRows(page).getByTestId("entry-chip")).toBeFocused();

  await listRows(page).getByRole("button", { name: moveMenu(APP_IDEAS.name) }).click();
  await page.getByRole("menuitem", { name: DELETE_ITEM }).click();
  await dialog.getByRole("button", { name: DELETE_CONFIRM }).click();
  await expect(listRows(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: LISTS_HEADING, exact: true })).toBeFocused();
});
