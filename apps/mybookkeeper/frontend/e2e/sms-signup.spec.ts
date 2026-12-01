import { randomUUID } from "crypto";
import { test, expect } from "./fixtures/auth";
import { PHONE_VIEWPORT } from "./fixtures/phone-viewport";
import {
  becomeSmsSender,
  deleteSmsConsents,
  resetSmsSignupLimit,
  restoreSmsSender,
  signupSent,
  storedSmsConsents,
} from "./fixtures/sms-consents";
import {
  SMS_CONSENT_CHECKBOX_LABEL,
  SMS_CONSENT_DISCLOSURE,
  SMS_CONSENT_VERSION,
} from "@mybookkeeper/api-client/constants/smsConsent";

/**
 * The public text sign-up page (/sms-signup) stores each answer, a yes or a
 * no, with the exact words shown; only the texting account sees the list
 * (/sms-consents). Each test names its sign-up with a unique marker, checks
 * what the server stored, then deletes it.
 */

test.describe("text sign-up page", () => {
  // Some tests make the E2E account the texting account for the whole server, so none run alongside another.
  test.describe.configure({ mode: "serial" });

  test.beforeEach(async ({ api }) => {
    await resetSmsSignupLimit(api);
  });

  test("a tenant on a phone agrees to texts and the exact wording is stored", async ({ page, api }) => {
    const marker = `e2e-sms-yes-${randomUUID()}`;
    await page.setViewportSize(PHONE_VIEWPORT);
    await page.goto("/sms-signup");

    const box = page.getByRole("checkbox", { name: SMS_CONSENT_CHECKBOX_LABEL });
    await expect(box).not.toBeChecked();
    for (const sentence of SMS_CONSENT_DISCLOSURE) {
      await expect(page.getByText(sentence, { exact: true }).first()).toBeVisible();
    }

    await page.getByLabel("Your name").fill(`Ravi ${marker}`);
    await page.getByLabel("Mobile number").fill("(713) 555-0100");
    await box.check();
    const sent = signupSent(page);
    await page.getByRole("button", { name: "Send" }).click();
    expect((await sent).status()).toBe(200);

    try {
      await expect(page.getByTestId("sms-signup-success")).toContainText("You agreed to receive text messages");
      const [stored, ...others] = await storedSmsConsents(api, marker);
      expect(others).toEqual([]);
      expect(stored).toMatchObject({
        signup_name: `Ravi ${marker}`,
        signup_phone: "+17135550100",
        consented: true,
        consent_version: SMS_CONSENT_VERSION,
      });
      expect(stored.consent_text).toContain(SMS_CONSENT_CHECKBOX_LABEL);
      for (const sentence of SMS_CONSENT_DISCLOSURE) {
        expect(stored.consent_text).toContain(sentence);
      }
      expect(stored.client_ip).not.toBeNull();
      expect(stored.user_agent).not.toBeNull();
    } finally {
      await deleteSmsConsents(api, marker);
    }
  });

  test("the box is optional: sending without it stores a no", async ({ page, api }) => {
    const marker = `e2e-sms-no-${randomUUID()}`;
    await page.goto("/sms-signup");

    await page.getByLabel("Your name").fill(`Ana ${marker}`);
    await page.getByLabel("Mobile number").fill("832-555-0199");
    const sent = signupSent(page);
    await page.getByRole("button", { name: "Send" }).click();
    expect((await sent).status()).toBe(200);

    try {
      await expect(page.getByTestId("sms-signup-success")).toContainText("doesn't affect renting");
      const [stored] = await storedSmsConsents(api, marker);
      expect(stored).toMatchObject({ consented: false, signup_phone: "+18325550199" });
    } finally {
      await deleteSmsConsents(api, marker);
    }
  });

  test("a number that isn't a US mobile is refused on the page and nothing is stored", async ({ page, api }) => {
    const marker = `e2e-sms-bad-${randomUUID()}`;
    await page.goto("/sms-signup");

    await page.getByLabel("Your name").fill(`Bad ${marker}`);
    await page.getByLabel("Mobile number").fill("555-0100");
    await page.getByRole("button", { name: "Send" }).click();

    await expect(page.getByText("Enter a US mobile number, like (713) 555-0100.")).toBeVisible();
    expect(await storedSmsConsents(api, marker)).toEqual([]);
  });

  test("the texting account opens its sign-ups from Tenants", async ({ authedPage, api }) => {
    const marker = `e2e-sms-list-${randomUUID()}`;
    const created = await api.post("/sms-consents/public", {
      data: {
        full_name: `Lee ${marker}`,
        mobile_phone: "(713) 555-0142",
        consent: true,
        consent_version: SMS_CONSENT_VERSION,
      },
    });
    expect(created.status()).toBe(200);
    await becomeSmsSender(api);

    try {
      await authedPage.goto("/tenants");
      await authedPage.getByTestId("tenants-text-signups-link").click();
      await expect(authedPage).toHaveURL(/\/sms-consents$/);

      const card = authedPage.getByTestId("sms-consent-card").filter({ hasText: marker });
      await expect(card).toContainText("(713) 555-0142");
      await expect(card).toContainText("Agreed to texts");
    } finally {
      await restoreSmsSender(api);
      await deleteSmsConsents(api, marker);
    }
  });

  test("any other account sees why it can't, and no Tenants link", async ({ authedPage }) => {
    await authedPage.goto("/tenants");
    await expect(authedPage.getByRole("heading", { level: 1, name: "Tenants" })).toBeVisible();
    await expect(authedPage.getByTestId("tenants-text-signups-link")).toHaveCount(0);

    await authedPage.goto("/sms-consents");
    await expect(authedPage.getByTestId("sms-consents-forbidden")).toContainText(
      "Only the account that sends MyBookkeeper's texts can see text sign-ups.",
    );
  });

  test("the list's skeleton has the cards' shape", async ({ authedPage, api }) => {
    await becomeSmsSender(api);
    try {
      let release: () => void = () => undefined;
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      await authedPage.route("**/api/sms-consents", async (route) => {
        await held;
        await route.continue();
      });

      await authedPage.goto("/sms-consents");
      const skeleton = authedPage.getByTestId("sms-consents-skeleton");
      await expect(skeleton).toBeVisible();
      await expect(skeleton.locator(":scope > div.rounded-lg.border")).toHaveCount(3);

      release();
      await expect(skeleton).toHaveCount(0);
    } finally {
      await restoreSmsSender(api);
    }
  });
});

test.describe("about page", () => {
  test("is public and names the business, the texts and the policies", async ({ page }) => {
    await page.goto("/about");

    await expect(page).toHaveURL(/\/about$/);
    await expect(page.getByRole("heading", { level: 1, name: "About MyBookkeeper" })).toBeVisible();
    await expect(page.getByText("Business name")).toBeVisible();
    await expect(page.getByRole("link", { name: "text sign-up page" })).toHaveAttribute("href", "/sms-signup");

    await page.getByRole("link", { name: "text sign-up page" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Rent reminders by text" })).toBeVisible();
  });
});
