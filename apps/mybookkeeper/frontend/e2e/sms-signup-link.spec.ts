import { randomUUID } from "crypto";
import { test, expect, type APIRequestContext } from "./fixtures/auth";
import { deleteApplicant } from "./fixtures/applicants";
import { PHONE_VIEWPORT } from "./fixtures/phone-viewport";
import {
  becomeSmsSender,
  createSignupLink,
  deleteLinkedSmsConsents,
  linkedSmsConsents,
  resetSmsSignupLimit,
  restoreSmsSender,
} from "./fixtures/sms-consents";
import { SMS_CONSENT_CHECKBOX_LABEL, SMS_CONSENT_VERSION } from "@mybookkeeper/api-client/constants/smsConsent";
import { SMS_SIGNUP_LINK_INVALID_MESSAGE } from "@mybookkeeper/api-client/constants/textSignupLink";

/**
 * A tenant's own text sign-up link (/sms-signup/<token>): the landlord makes it
 * for one tenant, the tenant enters a number and chooses. Each test seeds its
 * own tenant through the real API, checks what the server stored, then deletes
 * the tenant's answers and links before the tenant.
 */

const LINKED_SIGNUP_PATH = /\/api\/sms-consents\/public\/[^/]+$/;

async function seedTenant(api: APIRequestContext, name: string): Promise<string> {
  const response = await api.post("/test/seed-applicant", { data: { stage: "lease_signed", legal_name: name } });
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { id: string }).id;
}

async function setPhone(api: APIRequestContext, applicantId: string, phone: string | null): Promise<void> {
  const response = await api.patch(`/applicants/${applicantId}/contact-phone`, { data: { contact_phone: phone } });
  expect(response.ok()).toBe(true);
}

async function phoneOnRecord(api: APIRequestContext, applicantId: string): Promise<string | null> {
  const response = await api.post(`/applicants/${applicantId}/sensitive`);
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { contact_phone: string | null }).contact_phone;
}

async function textSignupStatus(api: APIRequestContext, applicantId: string): Promise<string> {
  const overview = await api.get(`/rent-reminders/tenants/${applicantId}`);
  expect(overview.ok()).toBe(true);
  return ((await overview.json()) as { text_signup: string }).text_signup;
}

async function removeTenant(api: APIRequestContext, applicantId: string): Promise<void> {
  await deleteLinkedSmsConsents(api, applicantId);
  await deleteApplicant(api, applicantId);
}

test.describe("a tenant's own text sign-up link", () => {
  // Only the texting account can make a link. Which account that is is a
  // server-wide setting, so these specs run one at a time
  // (playwright.config.ts, TEXTING_ACCOUNT_SPECS).
  test.describe.configure({ mode: "serial" });

  test.beforeEach(async ({ api }) => {
    await resetSmsSignupLimit(api);
    await becomeSmsSender(api);
  });

  test.afterEach(async ({ api }) => {
    await restoreSmsSender(api);
  });

  test("a tenant on a phone agrees with a new number: the answer is theirs and their number is updated", async ({ page, api }) => {
    const applicantId = await seedTenant(api, `E2E Link Yes ${randomUUID()}`);
    try {
      await setPhone(api, applicantId, "(713) 555-0111");
      const token = await createSignupLink(api, applicantId);
      const otherLink = await createSignupLink(api, applicantId);

      await page.setViewportSize(PHONE_VIEWPORT);
      await page.goto(`/sms-signup/${token}`);
      await expect(page.getByLabel("Mobile number")).toBeVisible();
      await expect(page.getByLabel("Your name")).toHaveCount(0);
      const box = page.getByRole("checkbox", { name: SMS_CONSENT_CHECKBOX_LABEL });
      await expect(box).not.toBeChecked();

      await page.getByLabel("Mobile number").fill("(713) 555-0122");
      await box.check();
      const sent = page.waitForResponse((r) => LINKED_SIGNUP_PATH.test(r.url()) && r.request().method() === "POST");
      await page.getByRole("button", { name: "Send" }).click();
      expect((await sent).status()).toBe(200);
      await expect(page.getByTestId("sms-signup-success")).toContainText("You agreed to receive text messages");

      const [stored, ...others] = await linkedSmsConsents(api, applicantId);
      expect(others).toEqual([]);
      expect(stored).toMatchObject({
        source: "web_form",
        applicant_id: applicantId,
        signup_name: null,
        signup_phone: "+17135550122",
        consented: true,
        consent_version: SMS_CONSENT_VERSION,
      });
      expect(stored.consent_text).toContain(SMS_CONSENT_CHECKBOX_LABEL);
      expect(await phoneOnRecord(api, applicantId)).toBe("+17135550122");

      // A yes uses up every link the tenant was sent, not only this one.
      await page.reload();
      await expect(page.getByTestId("sms-signup-link-invalid")).toContainText(SMS_SIGNUP_LINK_INVALID_MESSAGE);
      await expect(page.getByTestId("sms-signup-form")).toHaveCount(0);
      expect((await api.get(`/sms-consents/public/${otherLink}`)).status()).toBe(404);

      expect(await textSignupStatus(api, applicantId)).toBe("signed_up");
    } finally {
      await removeTenant(api, applicantId);
    }
  });

  test("leaving the box unticked stores a no, changes nothing, and the link keeps working", async ({ page, api }) => {
    const applicantId = await seedTenant(api, `E2E Link No ${randomUUID()}`);
    try {
      await setPhone(api, applicantId, "(713) 555-0133");
      const token = await createSignupLink(api, applicantId);

      await page.goto(`/sms-signup/${token}`);
      await page.getByLabel("Mobile number").fill("(832) 555-0144");
      await page.getByRole("button", { name: "Send" }).click();
      await expect(page.getByTestId("sms-signup-success")).toContainText("doesn't affect renting");

      const [stored] = await linkedSmsConsents(api, applicantId);
      expect(stored).toMatchObject({ applicant_id: applicantId, consented: false, signup_phone: "+18325550144" });
      expect(await phoneOnRecord(api, applicantId)).toBe("+17135550133");
      expect((await api.get(`/sms-consents/public/${token}`)).status()).toBe(200);
      // A no through their link is the tenant's answer, whichever number they typed.
      expect(await textSignupStatus(api, applicantId)).toBe("declined");
    } finally {
      await removeTenant(api, applicantId);
    }
  });

  test("an unknown link shows the error, no form, and the server refuses an answer to it", async ({ page, api }) => {
    const token = `e2e-${randomUUID()}`;
    await page.goto(`/sms-signup/${token}`);

    await expect(page.getByTestId("sms-signup-link-invalid")).toContainText(SMS_SIGNUP_LINK_INVALID_MESSAGE);
    await expect(page.getByTestId("sms-signup-form")).toHaveCount(0);
    const refused = await api.post(`/sms-consents/public/${token}`, {
      data: { mobile_phone: "(713) 555-0155", consent: true, consent_version: SMS_CONSENT_VERSION },
    });
    expect(refused.status()).toBe(404);
    expect(await refused.json()).toEqual({ detail: SMS_SIGNUP_LINK_INVALID_MESSAGE });
  });

  test("the landlord adds the tenant's phone on the tenant page, which retires the links already sent", async ({ authedPage: page, api }) => {
    const applicantId = await seedTenant(api, `E2E Phone Edit ${randomUUID()}`);
    try {
      const token = await createSignupLink(api, applicantId);
      await page.goto(`/applicants/${applicantId}`);
      await page.getByTestId("sensitive-data-toggle").click();
      const phone = page.getByTestId("sensitive-contact-phone");
      await expect(phone).toContainText("—");

      await phone.getByRole("button", { name: "Add phone" }).click();
      await page.getByLabel("Phone").fill("(713) 555-0166");
      await page.getByRole("button", { name: "Save" }).click();

      await expect(page.getByText("Phone saved")).toBeVisible();
      await expect(phone.getByRole("link", { name: "(713) 555-0166" })).toBeVisible();
      expect(await phoneOnRecord(api, applicantId)).toBe("+17135550166");
      expect((await api.get(`/sms-consents/public/${token}`)).status()).toBe(404);
    } finally {
      await removeTenant(api, applicantId);
    }
  });
});
