/**
 * No-backend E2E: a tenant gets a second email address beside their first, and
 * the rent reminder says it goes to both and which one each send went to.
 *
 * Runs under playwright.layout.config.ts with the API fully mocked.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { json } from "@platform/ui/test-support/mockResponse";
import { toast } from "@platform/ui/test-support/toast";
import type { ApplicantSensitive } from "@mybookkeeper/api-client/types/applicant/applicant-sensitive";
import { APPLICANT_DETAIL, APPLICANT_ID } from "./fixtures/mockApplicant";
import { stubRentReminderTenant } from "./fixtures/mockRentReminderTenant";

const SENSITIVE: ApplicantSensitive = {
  dob: null,
  vehicle_make_model: null,
  contact_email: "jane@example.com",
  alternate_contact_email: null,
  contact_phone: null,
  references: [],
  screening_reports: [],
};

async function showPrivateDetails(page: Page, patchStatus = 200): Promise<unknown[]> {
  const bodies: unknown[] = [];
  await stubRentReminderTenant(page);
  await page.route(new RegExp(`/api/applicants/${APPLICANT_ID}/sensitive$`), (route) =>
    route.fulfill(json(SENSITIVE)),
  );
  await page.route(new RegExp(`/api/applicants/${APPLICANT_ID}/alternate-contact-email$`), (route) => {
    bodies.push(route.request().postDataJSON());
    if (patchStatus !== 200) {
      return route.fulfill({ status: patchStatus, contentType: "application/json", body: '{"detail":"refused"}' });
    }
    return route.fulfill(json({ ...APPLICANT_DETAIL, stage: "lease_signed" }));
  });
  await page.goto(`/applicants/${APPLICANT_ID}`);
  await page.getByRole("button", { name: /show sensitive data/i }).click();
  return bodies;
}

async function addAlternate(page: Page, address: string): Promise<void> {
  await page.getByRole("button", { name: "Add alternate email" }).click();
  await page.getByLabel("Alternate email", { exact: true }).fill(address);
  await page.getByRole("button", { name: "Save", exact: true }).click();
}

test("adds an alternate email beside the contact email, on a phone-width screen too", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const bodies = await showPrivateDetails(page);

  await addAlternate(page, "jane.work@example.org");

  await expect(toast(page, "Alternate email saved")).toBeVisible();
  expect(bodies).toEqual([{ alternate_contact_email: "jane.work@example.org" }]);
  await expect(page.getByTestId("sensitive-contact-email")).toContainText("jane@example.com");
  await expect(page.getByTestId("sensitive-alternate-email")).toContainText("jane.work@example.org");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("says on the field when the alternate repeats their email", async ({ page }) => {
  await showPrivateDetails(page, 409);

  await addAlternate(page, "jane@example.com");

  await expect(page.getByRole("alert")).toContainText("That's already their email. Enter a different address.");
  await expect(page.getByLabel("Alternate email", { exact: true })).toHaveValue("jane@example.com");
});
