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

/** Records a STOP or START as if texted from `phone` (E.164), past Twilio's signature check. */
export async function textKeyword(
  api: APIRequestContext,
  phone: string,
  keyword: "stop" | "start",
  messageSid: string,
): Promise<string> {
  const response = await api.post("/test/sms-consents/text-reply", {
    data: { phone, keyword, message_sid: messageSid },
  });
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { outcome: string }).outcome;
}

export async function storedTextReplies(api: APIRequestContext, messageSids: string[]): Promise<StoredSmsConsent[]> {
  const response = await api.get("/test/sms-consents/text-reply", {
    params: new URLSearchParams(messageSids.map((sid) => ["message_sid", sid])),
  });
  expect(response.ok()).toBe(true);
  return (await response.json()) as StoredSmsConsent[];
}

/** Deletes a test's text replies and checks none are left. */
export async function deleteTextReplies(api: APIRequestContext, messageSids: string[]): Promise<void> {
  const response = await api.delete("/test/sms-consents/text-reply", {
    params: new URLSearchParams(messageSids.map((sid) => ["message_sid", sid])),
  });
  expect(response.status()).toBe(204);
  expect(await storedTextReplies(api, messageSids)).toEqual([]);
}

/** Makes the tenant a sign-up link as their landlord and returns the token from its address. */
export async function createSignupLink(api: APIRequestContext, applicantId: string): Promise<string> {
  const response = await api.post(`/rent-reminders/tenants/${applicantId}/signup-link`);
  expect(response.status()).toBe(201);
  const { url } = (await response.json()) as { url: string };
  const token = url.split("/sms-signup/")[1];
  expect(token).toBeTruthy();
  return token;
}

/** Answers sent through a tenant's own sign-up link. */
export async function linkedSmsConsents(api: APIRequestContext, applicantId: string): Promise<StoredSmsConsent[]> {
  const response = await api.get(`/test/sms-consents/applicant/${applicantId}`);
  expect(response.ok()).toBe(true);
  return (await response.json()) as StoredSmsConsent[];
}

/** Deletes a tenant's linked answers and sign-up links (do this before deleting the tenant) and checks none are left. */
export async function deleteLinkedSmsConsents(api: APIRequestContext, applicantId: string): Promise<void> {
  expect((await api.delete(`/test/sms-consents/applicant/${applicantId}`)).status()).toBe(204);
  expect(await linkedSmsConsents(api, applicantId)).toEqual([]);
}
