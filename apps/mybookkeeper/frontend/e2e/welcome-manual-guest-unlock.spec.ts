/**
 * Guest unlock of a shared welcome manual — real backend, fresh org.
 *
 * 1. A wrong code shows the inline error; the right one opens the guide.
 * 2. Enough wrong codes pause the link: guests get the "isn't active" page,
 *    the host's share card shows the pause, and "Make a new link" ends it with
 *    a new link that opens while the old one stays closed.
 *
 * The guesses that pause the link go straight to the API, each from its own
 * address in X-Forwarded-For (what Caddy sets in production), so they are many
 * networks' guesses as in a real spread-out attack; no limit is bypassed.
 */
import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import { BACKEND_URL } from "./fixtures/config";
import { seededOrg } from "./fixtures/seeded-org";
import { createWelcomeManual, deleteWelcomeManual } from "./fixtures/welcome-manual";
import { GUESSING_NETWORK_PREFIX, SHARE_FREEZE_AFTER_FAILURES } from "./constants/welcomeManualUnlock";
import { WELCOME_MANUAL_SHARE_PAUSED_MESSAGES } from "@mybookkeeper/api-client/constants/welcomeManualSharePaused";

const org = seededOrg("welcome-manual-guest-unlock");

interface ShareResponse {
  share_token: string;
  share_pin: string;
  share_paused: boolean;
}

interface ManualDetail {
  share_token: string | null;
  share_paused: boolean;
}

function wrongPin(pin: string): string {
  const zeros = "0".repeat(pin.length);
  return pin === zeros ? "1".repeat(pin.length) : zeros;
}

async function sharedManual(api: APIRequestContext, title: string): Promise<{ id: string; share: ShareResponse }> {
  const manual = await createWelcomeManual(api, { title, seed_default_sections: true });
  const res = await api.post(`/welcome-manuals/${manual.id}/share`);
  expect(res.ok(), await res.text()).toBe(true);
  return { id: manual.id, share: (await res.json()) as ShareResponse };
}

async function manualDetail(api: APIRequestContext, id: string): Promise<ManualDetail> {
  const res = await api.get(`/welcome-manuals/${id}`);
  expect(res.ok(), await res.text()).toBe(true);
  return (await res.json()) as ManualDetail;
}

/** Wrong codes from as many networks as it takes to pause the link. */
async function pauseByGuessing(api: APIRequestContext, share: ShareResponse): Promise<void> {
  const run = Math.floor(Math.random() * 200);
  const statuses: number[] = [];
  for (let i = 0; i < SHARE_FREEZE_AFTER_FAILURES; i++) {
    const res = await api.post(`/public/welcome-manuals/${share.share_token}/unlock`, {
      data: { pin: wrongPin(share.share_pin) },
      headers: { "X-Forwarded-For": `${GUESSING_NETWORK_PREFIX}.${run}.${i}` },
    });
    statuses.push(res.status());
  }
  // The guess that pauses the link is answered as a wrong code, like every other.
  expect(statuses).toEqual(Array(SHARE_FREEZE_AFTER_FAILURES).fill(401));
}

async function openGuide(page: Page, token: string): Promise<void> {
  await page.goto(`/guide/${token}`);
  await expect(page.getByTestId("public-welcome-manual-gate-skeleton")).toBeHidden({ timeout: 15000 });
}

test.describe("Welcome manual guest unlock", () => {
  test("a wrong code shows the error and the right code opens the guide", async ({ page }) => {
    const title = `E2E Guest Guide ${Date.now()}`;
    const { id, share } = await sharedManual(org().api, title);
    try {
      await openGuide(page, share.share_token);
      await page.getByTestId("public-welcome-manual-pin-input").fill(wrongPin(share.share_pin));
      await page.getByTestId("public-welcome-manual-pin-submit").click();
      await expect(page.getByTestId("public-welcome-manual-pin-error")).toHaveText("Incorrect code — try again.");

      await page.getByTestId("public-welcome-manual-pin-input").fill(share.share_pin);
      await page.getByTestId("public-welcome-manual-pin-submit").click();
      await expect(page.getByText(title)).toBeVisible({ timeout: 10000 });
      await expect(page.getByTestId("public-welcome-manual-pin-form")).toBeHidden();

      expect((await manualDetail(org().api, id)).share_paused).toBe(false);
    } finally {
      await deleteWelcomeManual(org().api, id);
    }
  });

  test("a link paused by wrong codes is closed to guests until the host makes a new link", async ({
    page,
    playwright,
  }) => {
    const { id, share } = await sharedManual(org().api, `E2E Paused Guide ${Date.now()}`);
    const guest = await playwright.request.newContext({ baseURL: BACKEND_URL });
    try {
      await pauseByGuessing(guest, share);
      expect((await manualDetail(org().api, id)).share_paused).toBe(true);

      // Guests: even the right code can't open it.
      await openGuide(page, share.share_token);
      await expect(page.getByTestId("public-welcome-manual-not-active")).toBeVisible();
      const refused = await guest.post(`/public/welcome-manuals/${share.share_token}/unlock`, {
        data: { pin: share.share_pin },
      });
      expect(refused.status()).toBe(404);

      // Host: the share card says it's paused and hides the dead link and code.
      await org().signIn(page);
      await page.goto(`/welcome-manuals/${id}`);
      const banner = page.getByTestId("share-paused-banner");
      await expect(banner).toContainText(WELCOME_MANUAL_SHARE_PAUSED_MESSAGES.banner);
      await expect(page.getByTestId("share-link-url-input")).toBeHidden();
      await expect(page.getByTestId("share-pin-input")).toBeHidden();

      // One request replaces the link and code; the share is never stopped in between.
      const renewed = page.waitForResponse(
        (res) => res.request().method() === "POST" && res.url().endsWith(`/welcome-manuals/${id}/share/renew`),
      );
      await page.getByTestId("make-new-share-link-button").click();
      expect((await renewed).status()).toBe(200);
      await expect(page.getByText(WELCOME_MANUAL_SHARE_PAUSED_MESSAGES.made, { exact: true })).toBeVisible();
      await expect(banner).toBeHidden();
      await expect(page.getByTestId("share-link-url-input")).toBeVisible();

      const after = await manualDetail(org().api, id);
      expect(after.share_paused).toBe(false);
      expect(after.share_token).not.toBeNull();
      expect(after.share_token).not.toBe(share.share_token);
      await expect(page.getByTestId("share-link-url-input")).toHaveValue(new RegExp(`/guide/${after.share_token}$`));
      expect((await guest.get(`/public/welcome-manuals/${after.share_token}`)).status()).toBe(200);
      expect((await guest.get(`/public/welcome-manuals/${share.share_token}`)).status()).toBe(404);
    } finally {
      await guest.dispose();
      await deleteWelcomeManual(org().api, id);
    }
  });
});
