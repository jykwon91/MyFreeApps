import { test, expect, type APIRequestContext } from "./fixtures/auth";
import { deleteApplicant } from "./fixtures/applicants";
import { localToday } from "./fixtures/local-today";
import { toastRegion } from "@platform/ui/test-support/toast";

/**
 * E2E for the tenant rent reminders card.
 *
 * Drives the real stack: seed a signed tenant with an email and a monthly rent
 * schedule, turn on a weekly reminder through the form, check the preview shows
 * what the API says the tenant will read, then Send now. The backend runs with
 * ``EMAIL_BACKEND=console`` (see ``e2e-mybookkeeper.yml`` and ``.env.example``),
 * which only logs each email, so nothing is ever delivered. Texts stay off: the
 * plan is email-only, so no SMS sender is touched.
 */

const MONTHLY_RENT = "1500";
const PAYMENT_INSTRUCTIONS = "Zelle to e2e-host@example.com";

interface Preview {
  due_date: string;
  amount: string;
  message: string;
  send_now_message: string;
  sent_channels: string[];
}

interface Send {
  id: string;
  due_date: string;
  channel: string;
  status: string;
  amount: string;
  error_code: string | null;
}

async function seedTenant(api: APIRequestContext, name: string, email: string): Promise<string> {
  const res = await api.post("/test/seed-applicant", {
    data: { stage: "lease_signed", legal_name: name, contact_email: email, seed_event: true },
  });
  if (!res.ok()) {
    throw new Error(`seedApplicant failed: ${res.status()} ${await res.text()}`);
  }
  return ((await res.json()) as { id: string }).id;
}

/** A monthly rent schedule starting on the first of the host's current month. */
async function seedMonthlySchedule(api: APIRequestContext, applicantId: string): Promise<void> {
  const today = localToday();
  const res = await api.post("/rent-ledger/schedules", {
    data: {
      applicant_id: applicantId,
      amount: MONTHLY_RENT,
      cadence: "monthly",
      start_date: `${today.slice(0, 7)}-01`,
      today,
    },
  });
  if (!res.ok()) {
    throw new Error(`seed schedule failed: ${res.status()} ${await res.text()}`);
  }
}

async function getPreview(api: APIRequestContext, applicantId: string): Promise<Preview> {
  const res = await api.get(`/rent-reminders/tenants/${applicantId}/preview`);
  if (!res.ok()) throw new Error(`getPreview failed: ${res.status()} ${await res.text()}`);
  return (await res.json()) as Preview;
}

async function getSends(api: APIRequestContext, applicantId: string): Promise<Send[]> {
  const res = await api.get(`/rent-reminders/tenants/${applicantId}/sends`);
  if (!res.ok()) throw new Error(`getSends failed: ${res.status()} ${await res.text()}`);
  return (await res.json()) as Send[];
}

/** Turns on an email-only weekly reminder through the form. */
async function setUpWeeklyEmailReminder(page: import("@playwright/test").Page): Promise<void> {
  await page.getByTestId("rent-reminder-setup").click();
  await expect(page.getByTestId("rent-reminder-form")).toBeVisible();
  await page.getByTestId("rent-reminder-frequency-weekly").click();
  await page.getByTestId("rent-reminder-instructions").fill(PAYMENT_INSTRUCTIONS);
  await expect(page.getByTestId("rent-reminder-email")).toBeChecked();
  await page.getByTestId("rent-reminder-save").click();
  await expect(page.getByTestId("rent-reminder-form")).toBeHidden();
}

test.describe("Rent reminders", () => {
  test("set a weekly reminder, preview it, Send now emails the tenant — UI and DB agree", async ({
    authedPage: page,
    api,
  }) => {
    const runId = Date.now();
    let applicantId = "";

    try {
      applicantId = await seedTenant(api, `Remi Reminder${runId}`, `tenant-${runId}@example.com`);
      await seedMonthlySchedule(api, applicantId);

      await page.goto(`/applicants/${applicantId}`);
      await expect(page.getByTestId("rent-reminder-empty")).toBeVisible({ timeout: 15000 });
      await setUpWeeklyEmailReminder(page);

      // The plan was really stored: the card summarises it and the API has it.
      await expect(page.getByTestId("rent-reminder-card")).toBeVisible();
      const overviewRes = await api.get(`/rent-reminders/tenants/${applicantId}`);
      expect(overviewRes.ok()).toBeTruthy();
      const { plan } = (await overviewRes.json()) as {
        plan: { frequency: string; email_enabled: boolean; sms_enabled: boolean; payment_instructions: string };
      };
      expect(plan.frequency).toBe("weekly");
      expect(plan.email_enabled).toBe(true);
      expect(plan.sms_enabled).toBe(false);
      expect(plan.payment_instructions).toBe(PAYMENT_INSTRUCTIONS);

      // The preview shows exactly what the API says the tenant will read.
      const preview = await getPreview(api, applicantId);
      expect(preview.sent_channels).toEqual([]);
      await expect(page.getByTestId("rent-reminder-message")).toHaveText(preview.message);
      expect(preview.message).toContain("Hi Remi,");
      expect(preview.message).toContain(`Pay via ${PAYMENT_INSTRUCTIONS}.`);
      await expect(page.getByTestId("rent-reminder-history-empty")).toBeVisible();
      expect(await getSends(api, applicantId)).toHaveLength(0);

      const sendNow = page.getByTestId("rent-reminder-send-now");
      await expect(sendNow).toHaveText("Send email now");
      await sendNow.click();

      await expect(toastRegion(page).getByText("Reminder sent by email.")).toBeVisible();
      await expect(sendNow).toHaveText("Sent for this due date");
      await expect(sendNow).toBeDisabled();
      const historyRow = page.getByTestId("rent-reminder-history-row");
      await expect(historyRow).toHaveCount(1);
      await expect(historyRow).toContainText("Email");

      // One email row, sent, for the previewed due date and amount.
      const sends = await getSends(api, applicantId);
      expect(sends).toHaveLength(1);
      expect(sends[0].channel).toBe("email");
      expect(sends[0].status).toBe("sent");
      expect(sends[0].error_code).toBeNull();
      expect(sends[0].due_date).toBe(preview.due_date);
      expect(sends[0].amount).toBe(preview.amount);
      expect((await getPreview(api, applicantId)).sent_channels).toEqual(["email"]);
    } finally {
      if (applicantId) await deleteApplicant(api, applicantId);
    }

    // The tenant and everything hanging off it (plan, sends, schedule) are gone.
    const gone = await api.get(`/rent-reminders/tenants/${applicantId}`);
    expect(gone.status()).toBe(404);
  });

  test("without a rent schedule there is nothing to remind about", async ({
    authedPage: page,
    api,
  }) => {
    const runId = Date.now();
    let applicantId = "";

    try {
      applicantId = await seedTenant(api, `Remi NoSchedule${runId}`, `tenant-ns-${runId}@example.com`);

      await page.goto(`/applicants/${applicantId}`);
      await expect(page.getByTestId("rent-reminder-empty")).toBeVisible({ timeout: 15000 });
      await setUpWeeklyEmailReminder(page);

      await expect(page.getByTestId("rent-reminder-preview-none")).toBeVisible();
      await expect(page.getByTestId("rent-reminder-send-now")).toHaveCount(0);
      const res = await api.get(`/rent-reminders/tenants/${applicantId}/preview`);
      expect(res.ok()).toBeTruthy();
      expect(await res.json()).toBeNull();
      expect(await getSends(api, applicantId)).toHaveLength(0);
    } finally {
      if (applicantId) await deleteApplicant(api, applicantId);
    }
  });
});
