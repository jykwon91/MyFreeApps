/**
 * No-backend E2E: a user outside private testing (GET /users/me says ai_enabled: false) opens the Add
 * application dialog. Reading a link needs AI, so it says so and sends nothing, instead of letting the
 * server's 403 come back as "Couldn't fetch that URL". Typing a company by hand still works.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubSignedInShell, TEST_USER } from "@platform/ui/test-support/mockSession";
import { mockCompany } from "./fixtures/mockData";

const COMPANY = mockCompany();
const COMPANIES_ENDPOINT = /\/api\/companies(\?|$)/;
const APPLICATIONS_ENDPOINT = /\/api\/applications(\?|$)/;
const EXTRACT_ENDPOINT = /\/api\/applications\/extract-from-url$/;
const NOTICE = "AI features are in private testing.";

async function stubAddFlow(page: Page): Promise<string[]> {
  const extractCalls: string[] = [];
  await stubSignedInShell(page, { user: { ...TEST_USER, ai_enabled: false } });
  await page.route(COMPANIES_ENDPOINT, (route) => route.fulfill(json({ items: [COMPANY], total: 1 })));
  await page.route(APPLICATIONS_ENDPOINT, (route) => route.fulfill(json({ items: [], total: 0 })));
  await page.route(EXTRACT_ENDPOINT, (route) => {
    extractCalls.push(route.request().url());
    return route.fulfill(json({ detail: { code: "ai_not_enabled" } }, 403));
  });
  return extractCalls;
}

test("without AI, the link step says why, reads nothing, and the manual path still opens", async ({ page }) => {
  const extractCalls = await stubAddFlow(page);
  await page.goto("/applications");
  await page.getByRole("button", { name: "Add application" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add application" });

  await expect(dialog.getByText(NOTICE)).toBeVisible();
  const field = dialog.getByLabel(/job posting url/i);
  await field.fill("https://jobs.example.com/posting/123");
  await field.press("Enter");
  await expect(dialog.getByRole("button", { name: /auto-fill/i })).toBeDisabled();
  expect(extractCalls).toEqual([]);
  await expect(page.getByText(/couldn't fetch that url/i)).toHaveCount(0);

  await dialog.getByText(/adding manually\? type a company name/i).click();
  await expect(dialog.getByLabel(/company name/i)).toBeEnabled();
});
