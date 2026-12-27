/**
 * No-backend E2E for asking for a password reset link: only an accepted request
 * shows "Check your inbox", the typed address is what the server was sent, and
 * a refused request keeps the form ready to retry.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { apiPath } from "@platform/ui/test-support/apiPath";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { CHECK_INBOX_HEADING, RECOVERY_EMAIL } from "./constants/accountEmailCopy";

const FORGOT_PASSWORD = apiPath(/^\/auth\/forgot-password$/);

test("an accepted request shows the inbox screen for the typed address", async ({ page }) => {
  await stubUnmatchedApi(page);
  const sent: unknown[] = [];
  await page.route(FORGOT_PASSWORD, (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill(json(null, 202));
  });

  await page.goto("/forgot-password");
  const submit = page.getByRole("button", { name: "Send reset link" });
  await expect(submit).toBeDisabled();

  await page.getByLabel("Email").fill(RECOVERY_EMAIL);
  await submit.click();

  await expect(page.getByRole("heading", { name: CHECK_INBOX_HEADING })).toBeVisible();
  await expect(page.getByText(RECOVERY_EMAIL, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to sign in" })).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ email: RECOVERY_EMAIL });
});

test("a refused request shows its reason, keeps the address and lets the operator retry", async ({ page }) => {
  await stubUnmatchedApi(page);
  await page.route(FORGOT_PASSWORD, (route) => route.fulfill(json({ detail: "Too many attempts" }, 429)));

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(RECOVERY_EMAIL);
  const submit = page.getByRole("button", { name: "Send reset link" });
  await submit.click();

  await expect(page.getByRole("alert")).toHaveText("Too many attempts. Wait a few minutes and try again.");
  await expect(page.getByRole("heading", { name: CHECK_INBOX_HEADING })).toHaveCount(0);
  await expect(page.getByLabel("Email")).toHaveValue(RECOVERY_EMAIL);
  await expect(submit).toBeEnabled();
});
