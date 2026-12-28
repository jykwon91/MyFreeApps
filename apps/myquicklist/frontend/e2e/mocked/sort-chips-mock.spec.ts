/**
 * No-backend E2E for the sort chip: a pending note is polled until it is
 * filed (and the live region says where), an unsure guess is a one-tap
 * confirm, an unsure note with no guess asks for a list, and any other
 * failure offers "Try sorting again". No chip ever shows an error code.
 */
import type { Page } from "@playwright/test";
import { CATEGORY_STATUS } from "@myquicklist/api-client/constants/categoryStatus";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import {
  CAPTURE_FIELD,
  CHOOSE_A_LIST,
  JUST_CAPTURED,
  LEFT_IN_UNSORTED,
  SORTING,
  TRY_SORTING_AGAIN,
  UNSORTED_CHIP,
  filedIn,
} from "./constants/quickListCopy";
import { APP_IDEAS, GROCERIES } from "./fixtures/quickListFixtures";
import { stubQuickListApi } from "./fixtures/stubQuickListApi";

async function captureNote(page: Page, text: string) {
  await page.goto("/");
  await page.getByLabel(CAPTURE_FIELD).fill(text);
  await page.getByLabel(CAPTURE_FIELD).press("Enter");
  return page.getByRole("list", { name: JUST_CAPTURED }).getByTestId("entry-row").filter({ hasText: text });
}

test("a pending note is filed while the page watches, and the live region says where", async ({ page }) => {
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
  await page.waitForTimeout(2_500);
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
