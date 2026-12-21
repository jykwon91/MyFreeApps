/**
 * No-backend E2E for the check that gates starting a conversation (playwright.turnstile.config.ts builds the
 * site with a site key, so the check shows). Most specs stand in a fake widget, so the order of events is the
 * spec's, not Cloudflare's timing: the check shows above the composer, Send and the microphone wait for it and
 * say why, a failing check says so and can be retried, then POST /sessions carries the token in
 * X-Turnstile-Token and the first turn is answered. One smoke test runs Cloudflare's real widget on its
 * always-pass TEST key. The API is stubbed, so no token is verified here; the backend's own tests do that.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import type { Page } from "@playwright/test";
import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";
import { TURNSTILE_TOKEN_HEADER } from "@mylanguagetutor/api-client/constants/turnstileHeader";
import { DEFAULT_REPLY, LEARNER_GREETING } from "../mocked/constants/practiceText";
import { TYPING_ONLY_LABEL } from "../mocked/constants/practiceLabels";
import { GREETINGS } from "../mocked/fixtures/catalogFixtures";
import { openPractice, shownText } from "../mocked/fixtures/practiceScreen";
import { signedInTutor } from "../mocked/fixtures/signedInTutor";
import { completeTurn } from "../mocked/fixtures/turnEvents";
import { TURNSTILE_ALWAYS_PASS_TOKEN } from "./constants/turnstileTestKeys";
import { failCheck, FAKE_CHECK_FRAME, installFakeTurnstile, solveCheck } from "./fixtures/fakeTurnstile";

const CHECK_TEST_ID = "practice-check";
const FAILED_COPY = "The check could not load. Check your connection.";
const SOLVED_TOKEN = "solved-token";

/** The headers of every POST /sessions the page sends. */
function recordSessionRequests(page: Page): Record<string, string>[] {
  const sent: Record<string, string>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/sessions")) sent.push(request.headers());
  });
  return sent;
}

test("Send waits for the check, then the first answer starts the conversation with the token", async ({ page }) => {
  await installFakeTurnstile(page);
  const api = await signedInTutor(page, { turns: [completeTurn({ reply: DEFAULT_REPLY })] });
  const sessionRequests = recordSessionRequests(page);

  await openPractice(page, GREETINGS.title);
  await expect(page.getByTestId(FAKE_CHECK_FRAME)).toBeVisible();
  const send = page.getByRole("button", { name: "Send", exact: true });
  await page.getByLabel(TYPING_ONLY_LABEL).fill(LEARNER_GREETING);

  await expect(page.getByText(PRACTICE_COPY.checkFirst)).toBeVisible();
  await expect(send).toBeDisabled();

  await solveCheck(page, SOLVED_TOKEN);
  await expect(send).toBeEnabled();
  await expect(page.getByText(PRACTICE_COPY.checkFirst)).toHaveCount(0);
  await send.click();

  await expect(shownText(page, DEFAULT_REPLY)).toBeVisible();
  expect(sessionRequests).toHaveLength(1);
  expect(sessionRequests[0][TURNSTILE_TOKEN_HEADER.toLowerCase()]).toBe(SOLVED_TOKEN);
  expect(api.turnRequests).toHaveLength(1);
  // The conversation exists, so the check is gone.
  await expect(page.getByTestId(FAKE_CHECK_FRAME)).toHaveCount(0);
});

test("the check sits above the composer", async ({ page }) => {
  await installFakeTurnstile(page);
  await signedInTutor(page);

  await openPractice(page, GREETINGS.title);
  const check = await page.getByTestId(CHECK_TEST_ID).boundingBox();
  const field = await page.getByLabel(TYPING_ONLY_LABEL).boundingBox();

  expect(check).not.toBeNull();
  expect(field).not.toBeNull();
  expect(check!.y + check!.height).toBeLessThanOrEqual(field!.y);
});

test("a check that can't load says so and can be tried again, with Send off meanwhile", async ({ page }) => {
  await installFakeTurnstile(page);
  await signedInTutor(page);

  await openPractice(page, GREETINGS.title);
  await page.getByLabel(TYPING_ONLY_LABEL).fill(LEARNER_GREETING);
  await failCheck(page);

  await expect(page.getByRole("alert").filter({ hasText: FAILED_COPY })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeDisabled();

  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: FAILED_COPY })).toHaveCount(0);
  await solveCheck(page, SOLVED_TOKEN);
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
});

test("smoke: Cloudflare's real widget on its always-pass key lets the first answer through", async ({ page }) => {
  await signedInTutor(page, { turns: [completeTurn({ reply: DEFAULT_REPLY })] });
  const sessionRequests = recordSessionRequests(page);

  await openPractice(page, GREETINGS.title);
  await page.getByLabel(TYPING_ONLY_LABEL).fill(LEARNER_GREETING);
  const send = page.getByRole("button", { name: "Send", exact: true });
  await expect(send).toBeEnabled({ timeout: 30000 });
  await send.click();

  await expect(shownText(page, DEFAULT_REPLY)).toBeVisible();
  expect(sessionRequests[0][TURNSTILE_TOKEN_HEADER.toLowerCase()]).toBe(TURNSTILE_ALWAYS_PASS_TOKEN);
});
