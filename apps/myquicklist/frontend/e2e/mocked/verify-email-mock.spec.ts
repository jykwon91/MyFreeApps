/**
 * No-backend E2E for the email-verification link: the token is posted, success
 * (or an already-verified answer) offers sign-in, a refusal or a link without
 * a token says it could not verify.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { apiPath } from "@platform/ui/test-support/apiPath";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import {
  COULDNT_VERIFY_HEADING,
  NO_VERIFY_TOKEN_COPY,
  VERIFIED_HEADING,
  VERIFY_TOKEN,
} from "./constants/accountEmailCopy";

const VERIFY = apiPath(/^\/auth\/verify$/);

test("a valid link verifies the email and offers sign-in", async ({ page }) => {
  await stubUnmatchedApi(page);
  const sent: unknown[] = [];
  await page.route(VERIFY, (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill(json({ id: "u1", email: "operator@example.com", is_verified: true }));
  });

  await page.goto(`/verify-email?token=${VERIFY_TOKEN}`);

  await expect(page.getByRole("heading", { name: VERIFIED_HEADING })).toBeVisible();
  // The dev server's StrictMode runs the page's effect twice, so count nothing but what was sent.
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.every((body) => JSON.stringify(body) === JSON.stringify({ token: VERIFY_TOKEN }))).toBe(true);
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("a refused token says it could not verify", async ({ page }) => {
  await stubUnmatchedApi(page);
  await page.route(VERIFY, (route) => route.fulfill(json({ detail: "VERIFY_USER_BAD_TOKEN" }, 400)));

  await page.goto(`/verify-email?token=${VERIFY_TOKEN}`);

  await expect(page.getByRole("heading", { name: COULDNT_VERIFY_HEADING })).toBeVisible();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("heading", { name: VERIFIED_HEADING })).toHaveCount(0);
});

test("a link with no token says so without calling the server", async ({ page }) => {
  await stubUnmatchedApi(page);
  let calls = 0;
  await page.route(VERIFY, (route) => {
    calls += 1;
    return route.fulfill(json({}));
  });

  await page.goto("/verify-email");

  await expect(page.getByRole("heading", { name: COULDNT_VERIFY_HEADING })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText(NO_VERIFY_TOKEN_COPY);
  expect(calls).toBe(0);
});
