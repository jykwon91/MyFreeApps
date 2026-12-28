/**
 * No-backend E2E for Capture: a saved note shows at once as "Sorting…", the
 * box clears and says "Saved.", Shift+Enter is a new line, and a failed save
 * keeps the words and sends the same client_id again.
 */
import type { EntryCreateRequest } from "@myquicklist/api-client/types/entry/entry-create-request";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { createGate } from "@platform/ui/test-support/gate";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import { toast } from "@platform/ui/test-support/toast";
import {
  CAPTURE_FIELD,
  JUST_CAPTURED,
  SAVE,
  SAVED,
  SAVE_FAILED,
  SAVING,
  SORTING,
} from "./constants/quickListCopy";
import { stubQuickListApi } from "./fixtures/stubQuickListApi";

function captures(writes: { method: string; path: string; body: unknown }[]): EntryCreateRequest[] {
  return writes.filter((write) => write.method === "POST" && write.path === "/entries").map((write) => write.body as EntryCreateRequest);
}

test("a saved note shows at once as Sorting…, then the box clears and says Saved.", async ({ page }) => {
  await stubSignedInShell(page);
  const hold = createGate();
  const api = await stubQuickListApi(page, { holdCaptures: hold });
  await page.goto("/");

  const field = page.getByLabel(CAPTURE_FIELD);
  await expect(field).toBeFocused();
  await expect(page.getByText("0 / 10,000")).toBeVisible();
  await expect(page.getByRole("button", { name: SAVE })).toBeDisabled();

  await field.fill("oat milk and eggs");
  await expect(page.getByText("17 / 10,000")).toBeVisible();
  await field.press("Enter");

  const recent = page.getByRole("list", { name: JUST_CAPTURED });
  const row = recent.getByTestId("entry-row").first();
  await expect(row).toContainText("oat milk and eggs");
  await expect(row.getByTestId("entry-chip")).toHaveText(SORTING);
  await expect(page.getByRole("button", { name: SAVING })).toBeDisabled();
  await expect(field).toHaveAttribute("readonly");

  hold.release();
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  await expect(page.getByTestId("page-status")).toHaveText(SAVED);
  await expect(recent.getByTestId("entry-row")).toHaveCount(1);
  expect(captures(api.writes)).toEqual([expect.objectContaining({ text: "oat milk and eggs" })]);
  expect(api.entries().map((entry) => entry.text)).toEqual(["oat milk and eggs"]);
});

test("Shift+Enter makes a new line and Enter saves both lines", async ({ page }) => {
  await stubSignedInShell(page);
  const api = await stubQuickListApi(page);
  await page.goto("/");

  const field = page.getByLabel(CAPTURE_FIELD);
  await field.pressSequentially("tent stakes");
  await field.press("Shift+Enter");
  await field.pressSequentially("camp stove");
  await expect(field).toHaveValue("tent stakes\ncamp stove");
  expect(captures(api.writes)).toEqual([]);

  await field.press("Enter");
  await expect(field).toHaveValue("");
  expect(captures(api.writes).map((sent) => sent.text)).toEqual(["tent stakes\ncamp stove"]);
  await expect(page.getByRole("list", { name: JUST_CAPTURED }).getByTestId("entry-text")).toHaveText("tent stakes\ncamp stove");
});

test("a failed save keeps the words, drops the row, and Save again sends the same client_id", async ({ page }) => {
  await stubSignedInShell(page);
  const api = await stubQuickListApi(page, { failCaptures: 1 });
  await page.goto("/");

  const field = page.getByLabel(CAPTURE_FIELD);
  await field.fill("call the vet");
  await page.getByRole("button", { name: SAVE }).click();

  await expect(toast(page, SAVE_FAILED)).toBeVisible();
  await expect(field).toHaveValue("call the vet");
  await expect(page.getByRole("list", { name: JUST_CAPTURED })).toHaveCount(0);

  await page.getByRole("button", { name: SAVE }).click();
  await expect(field).toHaveValue("");
  await expect(page.getByRole("list", { name: JUST_CAPTURED }).getByTestId("entry-row")).toHaveCount(1);

  const [first, retry] = captures(api.writes);
  expect(retry?.client_id).toBe(first?.client_id);
  expect(retry?.captured_at).toBe(first?.captured_at);
  expect(api.entries()).toHaveLength(1);
});
