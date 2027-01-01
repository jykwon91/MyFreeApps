/**
 * No-backend E2E for the sort chip: a pending note is polled until it is
 * filed (and the live region says where), an unsure guess is a one-tap
 * confirm, an unsure note with no guess asks for a list, and any other
 * failure offers "Try sorting again" (and stays "Sorting…" across a reload
 * until the result lands). A note still sorting after a minute says "Still
 * sorting", polling stops, and its menu can try again. Polling pauses while
 * the tab is hidden. No chip ever shows an error code.
 */
import type { Page } from "@playwright/test";
import { CATEGORY_STATUS } from "@myquicklist/api-client/constants/categoryStatus";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import {
  CAPTURE_FIELD,
  CHOOSE_A_LIST,
  JUST_CAPTURED,
  STILL_SORTING,
  LEFT_IN_UNSORTED,
  SORTING,
  TRY_SORTING_AGAIN,
  UNSORTED_CHIP,
  filedIn,
  moveMenu,
} from "./constants/quickListCopy";
import { APP_IDEAS, GROCERIES, UNSORTED, entryOf } from "./fixtures/quickListFixtures";
import { stubQuickListApi } from "./fixtures/stubQuickListApi";

const POLL_MS = 2_000;
const STALL_MS = 60_000;

async function setTabHidden(page: Page, hidden: boolean) {
  await page.evaluate((isHidden) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (isHidden ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

async function captureNote(page: Page, text: string) {
  await page.goto("/");
  await page.getByLabel(CAPTURE_FIELD).fill(text);
  await page.getByLabel(CAPTURE_FIELD).press("Enter");
  return page.getByRole("list", { name: JUST_CAPTURED }).getByTestId("entry-row").filter({ hasText: text });
}

test("a pending note is filed while the page watches, and the live region says where", async ({ page }) => {
  await page.clock.install();
  await stubSignedInShell(page);
  const api = await stubQuickListApi(page, {
    sort: () => ({ status: CATEGORY_STATUS.SORTED, listId: GROCERIES.id, afterReads: 2 }),
  });

  const row = await captureNote(page, "sourdough bread");
  await expect(row.getByTestId("entry-chip")).toHaveText(SORTING);
  await expect(row.getByTestId("entry-chip")).toHaveText(GROCERIES.name, { timeout: 10_000 });
  await expect(page.getByTestId("page-status")).toHaveText(filedIn(GROCERIES.name));
  expect(api.entries()[0]?.list_id).toBe(GROCERIES.id);

  const reads = api.entryReads();
  await page.clock.runFor(POLL_MS * 5);
  expect(api.entryReads()).toBe(reads);
});

test("an unsure guess is offered as a one-tap confirm", async ({ page }) => {
  await stubSignedInShell(page);
  const api = await stubQuickListApi(page, {
    sort: () => ({ status: CATEGORY_STATUS.FAILED, error: "low_confidence", suggestedListId: GROCERIES.id }),
  });

  const row = await captureNote(page, "more of those crackers");
  await expect(row.getByTestId("entry-chip")).toHaveText(UNSORTED_CHIP, { timeout: 10_000 });
  await expect(page.getByTestId("page-status")).toHaveText(LEFT_IN_UNSORTED);
  const confirm = row.getByRole("button", { name: `Move to ${GROCERIES.name}` });
  await expect(confirm).toHaveText(`${GROCERIES.name}?`);
  await expect(row).not.toContainText("low_confidence");

  await confirm.click();
  await expect(row.getByTestId("entry-chip")).toHaveText(GROCERIES.name);
  await expect(confirm).toHaveCount(0);
  const entry = api.entries()[0];
  expect(api.writes.at(-1)).toEqual({ method: "PATCH", path: `/entries/${entry?.id}`, body: { list_id: GROCERIES.id } });
  expect(entry?.category_status).toBe(CATEGORY_STATUS.CORRECTED);
});

test("an unsure note with no guess asks for a list", async ({ page }) => {
  await stubSignedInShell(page);
  await stubQuickListApi(page, { sort: () => ({ status: CATEGORY_STATUS.FAILED, error: "low_confidence" }) });

  const row = await captureNote(page, "that thing from yesterday");
  await expect(row.getByTestId("entry-chip")).toHaveText(CHOOSE_A_LIST, { timeout: 10_000 });
  await expect(row.getByRole("button", { name: TRY_SORTING_AGAIN })).toHaveCount(0);
});

test("a failed sort can be tried again, and is then filed", async ({ page }) => {
  await stubSignedInShell(page);
  let attempts = 0;
  const api = await stubQuickListApi(page, {
    sort: () => {
      attempts += 1;
      if (attempts === 1) return { status: CATEGORY_STATUS.FAILED, error: "overloaded_error" };
      return { status: CATEGORY_STATUS.SORTED, listId: APP_IDEAS.id };
    },
  });

  const row = await captureNote(page, "an app that files my notes");
  await expect(row.getByTestId("entry-chip")).toHaveText(UNSORTED_CHIP, { timeout: 10_000 });
  await expect(row).not.toContainText("overloaded");

  await row.getByRole("button", { name: TRY_SORTING_AGAIN }).click();
  await expect(row.getByTestId("entry-chip")).toHaveText(APP_IDEAS.name, { timeout: 10_000 });
  await expect(page.getByTestId("page-status")).toHaveText(filedIn(APP_IDEAS.name));
  const entry = api.entries()[0];
  expect(api.writes.filter((write) => write.path === `/entries/${entry?.id}/categorize`)).toHaveLength(1);
});

test("a queued retry stays Sorting… across a reload until the result lands", async ({ page }) => {
  await page.clock.install();
  await stubSignedInShell(page);
  const note = entryOf("label maker for the pantry", UNSORTED.id, { category_error: "overloaded_error" });
  const api = await stubQuickListApi(page, {
    entries: [note],
    sort: () => ({ status: CATEGORY_STATUS.SORTED, listId: APP_IDEAS.id, afterReads: 3 }),
  });
  await page.goto("/");

  const row = page.getByRole("list", { name: JUST_CAPTURED }).getByTestId("entry-row");
  await expect(row.getByTestId("entry-chip")).toHaveText(UNSORTED_CHIP);
  await row.getByRole("button", { name: TRY_SORTING_AGAIN }).click();
  await expect(row.getByTestId("entry-chip")).toHaveText(SORTING);
  expect(api.entries()[0]?.category_status).toBe(CATEGORY_STATUS.PENDING);

  await page.reload();
  await expect(row.getByTestId("entry-chip")).toHaveText(SORTING);
  await expect(row.getByRole("button", { name: TRY_SORTING_AGAIN })).toHaveCount(0);

  await page.clock.runFor(POLL_MS * 3);
  await expect(row.getByTestId("entry-chip")).toHaveText(APP_IDEAS.name);
});

test("a note still sorting after a minute says so, polling stops, and its menu can try again", async ({ page }) => {
  await page.clock.install();
  await stubSignedInShell(page);
  const api = await stubQuickListApi(page, { sort: () => null });

  const row = await captureNote(page, "a note the categorizer never answers");
  const chip = row.getByTestId("entry-chip");
  await expect(chip).toHaveText(SORTING);
  await page.clock.runFor(STALL_MS + POLL_MS);
  await expect(chip).toHaveText(STILL_SORTING);

  await page.clock.runFor(POLL_MS * 2);
  const reads = api.entryReads();
  await page.clock.runFor(POLL_MS * 5);
  expect(api.entryReads()).toBe(reads);

  await row.getByRole("button", { name: moveMenu(STILL_SORTING) }).click();
  await page.getByRole("menuitem", { name: TRY_SORTING_AGAIN }).click();
  await expect(chip).toHaveText(SORTING);
  const entry = api.entries()[0];
  expect(api.writes.filter((write) => write.path === `/entries/${entry?.id}/categorize`)).toHaveLength(1);
  await page.clock.runFor(POLL_MS * 2);
  expect(api.entryReads()).toBeGreaterThan(reads);
});

test("polling pauses while the tab is hidden and picks up when it's back", async ({ page }) => {
  await page.clock.install();
  await stubSignedInShell(page);
  // Never sorted, so every 2 s tick while visible is one more read. A refetch on
  // focus (which a visibility change can also set off) is a single read, so a read
  // on each of three ticks in a row proves the poll itself resumed.
  const api = await stubQuickListApi(page, { sort: () => null });
  await page.goto("/");
  await setTabHidden(page, true);

  await page.getByLabel(CAPTURE_FIELD).fill("dish soap");
  await page.getByLabel(CAPTURE_FIELD).press("Enter");
  const chip = page.getByRole("list", { name: JUST_CAPTURED }).getByTestId("entry-chip");
  await expect(chip).toHaveText(SORTING);
  await page.clock.runFor(POLL_MS);
  const hiddenReads = api.entryReads();
  await page.clock.runFor(POLL_MS * 5);
  expect(api.entryReads()).toBe(hiddenReads);

  await setTabHidden(page, false);
  await page.clock.runFor(POLL_MS);
  for (let tick = 0; tick < 3; tick += 1) {
    const before = api.entryReads();
    await page.clock.runFor(POLL_MS);
    await expect.poll(() => api.entryReads()).toBeGreaterThan(before);
  }
});
