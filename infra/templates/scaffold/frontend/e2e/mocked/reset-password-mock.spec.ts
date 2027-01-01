/**
 * No-backend E2E for choosing a new password from the emailed link: the token
 * is sent with the new password, then removed from the address bar; a link
 * without a token says it is invalid.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { apiPath } from "@platform/ui/test-support/apiPath";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { INVALID_LINK_HEADING, NEW_PASSWORD, PASSWORD_UPDATED_HEADING, RESET_TOKEN } from "./constants/accountEmailCopy";

const RESET_PASSWORD = apiPath(/^\/auth\/reset-password$/);

test("a valid link resets the password and offers sign-in", async ({ page }) => {
  await stubUnmatchedApi(page);
  const sent: unknown[] = [];
  await page.route(RESET_PASSWORD, (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill(json(null, 200));
  });

  await page.goto(`/reset-password?token=${RESET_TOKEN}`);
  await expect(page).toHaveURL(/\/reset-password$/);
  const submit = page.getByRole("button", { name: "Reset password" });
  await expect(submit).toBeDisabled();

  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Confirm password").fill(NEW_PASSWORD);
  await submit.click();

  await expect(page.getByRole("heading", { name: PASSWORD_UPDATED_HEADING })).toBeVisible();
  expect(sent).toEqual([{ token: RESET_TOKEN, password: NEW_PASSWORD }]);

  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("a link the server refuses shows why and sends nothing to sign-in", async ({ page }) => {
  await stubUnmatchedApi(page);
  await page.route(RESET_PASSWORD, (route) => route.fulfill(json({ detail: "RESET_PASSWORD_BAD_TOKEN" }, 400)));

  await page.goto(`/reset-password?token=${RESET_TOKEN}`);
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Confirm password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Reset password" }).click();

  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("heading", { name: PASSWORD_UPDATED_HEADING })).toHaveCount(0);
});

test("a link with no token says it is invalid and points to a new one", async ({ page }) => {
  await stubUnmatchedApi(page);

  await page.goto("/reset-password");

  await expect(page.getByRole("heading", { name: INVALID_LINK_HEADING })).toBeVisible();
  await page.getByRole("link", { name: "Request new link" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
});
