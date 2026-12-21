/**
 * No-backend E2E for the check that gates starting a conversation, with Cloudflare's real widget and its
 * always-pass TEST site key (see playwright.turnstile.config.ts): the check shows above the composer,
 * Send waits for it and says why, then POST /sessions carries the token in X-Turnstile-Token and the first
 * turn is answered. The API is stubbed, so the token is not verified here; the backend's own tests do that.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { createGate } from "@platform/ui/test-support/gate";
import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";
import { TURNSTILE_TOKEN_HEADER } from "@mylanguagetutor/api-client/constants/turnstileHeader";
import { DEFAULT_REPLY, LEARNER_GREETING } from "../mocked/constants/practiceText";
import { TYPING_ONLY_LABEL } from "../mocked/constants/practiceLabels";
import { GREETINGS } from "../mocked/fixtures/catalogFixtures";
import { openPractice, shownText } from "../mocked/fixtures/practiceScreen";
import { signedInTutor } from "../mocked/fixtures/signedInTutor";
import { completeTurn } from "../mocked/fixtures/turnEvents";

const CHECK_SCRIPT = /challenges\.cloudflare\.com\/turnstile\/v0\/api\.js/;
const CHECK_TEST_ID = "practice-check";

test("Send waits for the check, then the first answer starts the conversation with the token", async ({ page }) => {
  const api = await signedInTutor(page, { turns: [completeTurn({ reply: DEFAULT_REPLY })] });
  // Cloudflare's script is held back, so the learner is seen waiting on the check before it can solve itself.
  const script = createGate();
  await page.route(CHECK_SCRIPT, async (route) => {
    await script.wait;
    await route.continue();
  });
  const sessionRequests: Record<string, string>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/sessions")) {
      sessionRequests.push(request.headers());
    }
  });

  await openPractice(page, GREETINGS.title);
  const check = page.getByTestId(CHECK_TEST_ID);
  await expect(check).toBeVisible();
  const send = page.getByRole("button", { name: "Send", exact: true });
  const field = page.getByLabel(TYPING_ONLY_LABEL);

  // Until the check passes: the reason shows, and Send stays off even with an answer typed.
  await field.fill(LEARNER_GREETING);
  await expect(page.getByText(PRACTICE_COPY.checkFirst)).toBeVisible();
  await expect(send).toBeDisabled();

  // The always-pass key solves itself once its script arrives.
  script.release();
  await expect(send).toBeEnabled({ timeout: 20000 });
  await expect(page.getByText(PRACTICE_COPY.checkFirst)).toHaveCount(0);

  await send.click();

  await expect(shownText(page, DEFAULT_REPLY)).toBeVisible();
  expect(sessionRequests).toHaveLength(1);
  expect(sessionRequests[0][TURNSTILE_TOKEN_HEADER.toLowerCase()]).toBeTruthy();
  expect(api.turnRequests).toHaveLength(1);
  // The conversation exists, so the check is gone.
  await expect(check).toHaveCount(0);
});

test("the check sits above the composer", async ({ page }) => {
  await signedInTutor(page);

  await openPractice(page, GREETINGS.title);
  const checkBox = page.getByTestId(CHECK_TEST_ID);
  // Cloudflare's frame has loaded once the check has a height of its own.
  await expect.poll(async () => (await checkBox.boundingBox())?.height ?? 0, { timeout: 20000 }).toBeGreaterThan(40);
  const check = await checkBox.boundingBox();
  const field = await page.getByLabel(TYPING_ONLY_LABEL).boundingBox();

  expect(check).not.toBeNull();
  expect(field).not.toBeNull();
  expect(check!.y + check!.height).toBeLessThanOrEqual(field!.y);
});
