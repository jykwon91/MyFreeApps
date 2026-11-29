import type { APIRequestContext, Page, Response } from "@playwright/test";
import { expect } from "@playwright/test";
import type { StoredClientErrorReport } from "./stored-client-error-report";

const ERRORS_PATH = "/api/errors";

/** Resolves with the response to the next report the page sends. */
export function reportSent(page: Page): Promise<Response> {
  return page.waitForResponse((response) => response.url().endsWith(ERRORS_PATH) && response.request().method() === "POST");
}

export async function storedClientErrorReports(api: APIRequestContext, marker: string): Promise<StoredClientErrorReport[]> {
  const response = await api.get("/test/client-error-reports", { params: { message_contains: marker } });
  expect(response.ok()).toBe(true);
  return (await response.json()) as StoredClientErrorReport[];
}

/** Deletes a test's reports and checks none are left. */
export async function deleteClientErrorReports(api: APIRequestContext, marker: string): Promise<void> {
  const response = await api.delete("/test/client-error-reports", { params: { message_contains: marker } });
  expect(response.status()).toBe(204);
  expect(await storedClientErrorReports(api, marker)).toEqual([]);
}
