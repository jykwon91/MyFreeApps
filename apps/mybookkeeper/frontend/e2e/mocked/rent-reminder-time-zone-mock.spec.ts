/**
 * No-backend E2E: a new rent reminder is set up in the host's own time zone,
 * and the form says which zone the send time is read in (it used to claim
 * "Central time" for everyone).
 *
 * Runs under playwright.layout.config.ts with the API fully mocked.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubRentReminderTenant } from "./fixtures/mockRentReminderTenant";
import { APPLICANT_ID } from "./fixtures/mockApplicant";

const NO_PLAN_OVERVIEW = {
  plan: null,
  sms: { available: false, allowed: true, from_number: null, signup_url: "https://mbk.example/sms-signup" },
  tenant_has_email: true,
  tenant_has_phone: false,
  tenant_signed_up_for_texts: false,
  text_signup: "not_yet",
};

test.use({ timezoneId: "America/Los_Angeles" });

test("a Pacific host sets up reminders in Pacific time, not Central", async ({ page }) => {
  const created: Record<string, unknown>[] = [];
  await stubRentReminderTenant(page);
  await page.route(new RegExp(`/api/rent-reminders/tenants/${APPLICANT_ID}$`), (route) =>
    route.fulfill(json(NO_PLAN_OVERVIEW)),
  );
  await page.route(new RegExp(`/api/rent-reminders/tenants/${APPLICANT_ID}/plan$`), async (route, request) => {
    created.push(request.postDataJSON());
    await route.fulfill(json({ ...request.postDataJSON(), id: "plan-1", applicant_id: APPLICANT_ID }));
  });

  await page.goto(`/applicants/${APPLICANT_ID}`);
  await page.getByTestId("rent-reminder-setup").click();

  await expect(page.getByText(/^At \(P[SD]T\)$/)).toBeVisible();
  await expect(page.getByText(/Central/)).toHaveCount(0);

  await page.getByTestId("rent-reminder-save").click();
  await expect.poll(() => created.length).toBe(1);
  expect(created[0].timezone).toBe("America/Los_Angeles");
});
