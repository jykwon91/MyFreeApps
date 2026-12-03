/**
 * No-backend E2E: a rent reminder text goes only to a number whose newest
 * sign-up on the public text sign-up page said yes. Until then the tenant's
 * reminders say so and link the sign-up page, and a text held back for it
 * says why in the history, while the email still goes.
 *
 * Runs under playwright.layout.config.ts with the API fully mocked.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubRentReminderTenant } from "./fixtures/mockRentReminderTenant";
import { APPLICANT_ID } from "./fixtures/mockApplicant";

const SIGNUP_URL = "https://mbk.example/sms-signup";

const OVERVIEW = {
  sms: { available: true, allowed: true, from_number: "+17135550199", signup_url: SIGNUP_URL },
  tenant_has_email: true,
  tenant_has_phone: true,
  tenant_signed_up_for_texts: false,
  text_signup: "not_yet",
  plan: {
    id: "plan-1",
    applicant_id: APPLICANT_ID,
    frequency: "weekly",
    due_weekday: 6,
    send_days_before: 1,
    send_time: "18:00:00",
    timezone: "America/Chicago",
    email_enabled: true,
    sms_enabled: true,
    amount_override: null,
    payment_instructions: "Zelle to host@example.com",
    is_active: true,
    created_at: "2026-10-15T00:00:00Z",
    updated_at: "2026-10-15T00:00:00Z",
  },
};

const PREVIEW = {
  due_date: "2026-11-29",
  send_at: "2026-11-28T18:00:00-06:00",
  amount: "300.00",
  period_start: "2026-11-29",
  period_end: "2026-12-05",
  message: "Hi Sonu, reminder: rent of $300 is due tomorrow (Sunday). Pay via Zelle to host@example.com.",
  send_now_message: "Hi Sonu, reminder: rent of $300 is due on Sunday, Nov 29. Pay via Zelle to host@example.com.",
  sent_channels: ["email"],
  possibly_sent: [],
};

const sendRow = (channel: "email" | "sms", status: "sent" | "failed", errorCode: string | null) => ({
  id: `send-${channel}`,
  due_date: "2026-11-22",
  channel,
  status,
  amount: "300.00",
  error_code: errorCode,
  created_at: "2026-11-21T00:00:00Z",
  sent_at: status === "sent" ? "2026-11-21T00:00:05Z" : null,
  confirmed_at: null,
});

async function showTenant(page: Page, overview: typeof OVERVIEW): Promise<void> {
  await stubRentReminderTenant(page);
  await page.route(new RegExp(`/api/rent-reminders/tenants/${APPLICANT_ID}$`), (route) =>
    route.fulfill(json(overview)),
  );
  await page.route(new RegExp(`/api/rent-reminders/tenants/${APPLICANT_ID}/preview`), (route) =>
    route.fulfill(json(PREVIEW)),
  );
  await page.route(new RegExp(`/api/rent-reminders/tenants/${APPLICANT_ID}/sends`), (route) =>
    route.fulfill(json([sendRow("sms", "failed", "sms_no_consent"), sendRow("email", "sent", null)])),
  );
  await page.goto(`/applicants/${APPLICANT_ID}`);
}

test("a tenant who hasn't signed up for texts is pointed to the sign-up page", async ({ page }) => {
  await showTenant(page, OVERVIEW);

  const note = page.getByTestId("rent-reminder-text-signup-note");
  await expect(note).toContainText("This tenant's number hasn't agreed to texts, so no text will go out.");
  await expect(note.getByRole("link", { name: SIGNUP_URL })).toHaveAttribute("href", SIGNUP_URL);

  const rows = page.getByTestId("rent-reminder-history-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: "hasn't agreed to texts on the text sign-up page, so it wasn't sent" })).toHaveCount(1);
  await expect(page.getByText("The text service refused it")).toHaveCount(0);

  await page.getByTestId("rent-reminder-edit").click();
  await expect(page.getByTestId("rent-reminder-text-signup-note")).toContainText(SIGNUP_URL);
});

test("a tenant whose number agreed to texts gets no sign-up note", async ({ page }) => {
  await showTenant(page, { ...OVERVIEW, tenant_signed_up_for_texts: true });

  await expect(page.getByTestId("rent-reminder-summary")).toBeVisible();
  await expect(page.getByTestId("rent-reminder-text-signup-note")).toHaveCount(0);
});
