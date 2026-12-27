/**
 * Full-stack E2E (real backend, real database, scripted Claude): a learner signs in, picks a language
 * and level, opens a scenario, types an answer, and sees the streamed reply and the correction the
 * backend sent. Runs through playwright.fullstack.config.ts.
 */
import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import { installSpeechFakes } from "../mocked/fixtures/speechFakes";
import { openPractice, sendTyped } from "../mocked/fixtures/practiceScreen";
import {
  E2E_ADMIN_EMAIL,
  E2E_ADMIN_PASSWORD,
  FAKE_CORRECTED_SPAN,
  FAKE_ERROR_SPAN,
  FAKE_EXPLANATION,
  FAKE_TUTOR_REPLY,
} from "./constants";

const CAFE_TITLE = "At the café";

async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
}

/** A first-time learner picks Spanish and a level; one who onboarded in an earlier run is already on their scenarios. */
async function finishOnboardingIfAsked(page: Page): Promise<void> {
  await page.waitForURL(/\/(onboarding\/language|scenarios)$/);
  if (!page.url().endsWith("/onboarding/language")) return;
  await page.getByRole("link", { name: /Spanish\s*Latin American/ }).click();
  await page.getByRole("radio", { name: /^Just starting/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/scenarios$/);
}

/** Deletes every conversation the run left behind, through the same API the website uses. Nothing to delete before sign-in. */
async function deleteConversations(page: Page, request: APIRequestContext): Promise<void> {
  // A test that failed before it navigated is still on about:blank, where localStorage is off limits.
  if (page.url() === "about:blank") return;
  const token = await page.evaluate(() => window.localStorage.getItem("token"));
  if (token === null) return;
  const headers = { Authorization: `Bearer ${token}` };
  const listed = await request.get("/api/sessions?limit=100", { headers });
  expect(listed.ok()).toBe(true);
  const { items } = (await listed.json()) as { items: { id: string }[] };
  for (const { id } of items) expect((await request.delete(`/api/sessions/${id}`, { headers })).status()).toBe(204);
  const after = (await (await request.get("/api/sessions?limit=100", { headers })).json()) as { total: number };
  expect(after.total).toBe(0);
}

test.beforeEach(async ({ page, request }) => {
  // Sign-in and email throttles are per network address, and every spec shares one.
  expect((await request.post("/api/_test/reset-rate-limit")).ok()).toBe(true);
  await installSpeechFakes(page, { recognition: false });
});

// After every test, pass or fail, so a failed run doesn't leave conversations in the database.
test.afterEach(async ({ page, request }) => {
  await deleteConversations(page, request);
});

test("a learner signs in, answers in the cafe, and sees the streamed reply with the backend's correction", async ({ page }) => {
  await signIn(page);
  await finishOnboardingIfAsked(page);
  await openPractice(page, CAFE_TITLE);

  await sendTyped(page, `Hola, quiero ${FAKE_ERROR_SPAN}`);

  await expect(page.getByText(FAKE_TUTOR_REPLY, { exact: true }).first()).toBeVisible();
  const suggestions = page.getByRole("list", { name: "Suggestions" });
  await expect(suggestions).toContainText(`"${FAKE_ERROR_SPAN}"`);
  await expect(suggestions).toContainText(`"${FAKE_CORRECTED_SPAN}"`);
  await expect(suggestions).toContainText(FAKE_EXPLANATION);
});
