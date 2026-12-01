import type { APIRequestContext, Page, Response } from "@playwright/test";
import { expect } from "@playwright/test";
import type { StoredSmsConsent } from "./stored-sms-consent";

const PUBLIC_SIGNUP_PATH = "/api/sms-consents/public";

/** Resolves with the response to the sign-up the page sends next. */
export function signupSent(page: Page): Promise<Response> {
  return page.waitForResponse(
    (response) => response.url().endsWith(PUBLIC_SIGNUP_PATH) && response.request().method() === "POST",
  );
}

export async function storedSmsConsents(api: APIRequestContext, marker: string): Promise<StoredSmsConsent[]> {
  const response = await api.get("/test/sms-consents", { params: { name_contains: marker } });
  expect(response.ok()).toBe(true);
  return (await response.json()) as StoredSmsConsent[];
}

/** Deletes a test's sign-ups and checks none are left. */
export async function deleteSmsConsents(api: APIRequestContext, marker: string): Promise<void> {
  const response = await api.delete("/test/sms-consents", { params: { name_contains: marker } });
  expect(response.status()).toBe(204);
  expect(await storedSmsConsents(api, marker)).toEqual([]);
}

/** Every E2E request comes from one network, so each test starts with the sign-up limit clear. */
export async function resetSmsSignupLimit(api: APIRequestContext): Promise<void> {
  expect((await api.post("/test/reset-sms-signup-limit")).status()).toBe(204);
}

/** Makes the signed-in E2E account the texting account until `restoreSmsSender`. */
export async function becomeSmsSender(api: APIRequestContext): Promise<void> {
  expect((await api.post("/test/sms-sender")).status()).toBe(204);
}

export async function restoreSmsSender(api: APIRequestContext): Promise<void> {
  expect((await api.delete("/test/sms-sender")).status()).toBe(204);
}
