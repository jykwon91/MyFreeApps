/**
 * No-backend E2E for what a note's chip menu and controls do: move it (and
 * put it back with a toast when the server refuses), close on Escape with
 * focus back on the chip, delete after a confirm, tick a checklist item done,
 * and tag a watch-and-listen note.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import { toast } from "@platform/ui/test-support/toast";
import {
  ADD_TAG,
  DELETE_CONFIRM,
  DELETE_ITEM,
  DELETE_TITLE,
  JUST_CAPTURED,
  MOVE_FAILED,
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
