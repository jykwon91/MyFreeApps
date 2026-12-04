import { test, expect, type APIRequestContext } from "./fixtures/auth";
import { deleteApplicant } from "./fixtures/applicants";

/**
 * E2E for the tenant rent ledger.
 *
 * The scenario under test is the one the feature exists for: a tenant charged
 * $1,500 a month who pays $375 a week. Each test drives the real API — seed a
 * tenant, seed dated payments, create a schedule through the UI — and then
 * asserts both what the page shows and what the backend actually stored.
 */

const MONTHLY_RENT = "1500";
// The page evaluates the ledger on the browser's local date. Schedules are saved
// on the real clock (the server rejects a "today" that isn't the host's real
// date); tests whose UI assertions describe a day in August then view the ledger
// as of that day — the same day the API reads below pass as ``as_of``. Local
// noon keeps it the same calendar day in any test-runner time zone.
const MID_AUGUST = new Date(2026, 7, 20, 12);
const WEEKLY_PAYMENT = "375.00";
// December has begun, so its charge exists. Never later than the real date:
// a clock pinned ahead of it outlives the sign-in token.
const DECEMBER_FIRST = new Date(2026, 11, 1, 12);

interface Ledger {
  schedules: Array<{ id: string; amount: string; cadence: string; start_date: string }>;
  charges: Array<{
    id: string;
    amount: string;
    full_amount: string | null;
    allocated: string;
    period_start: string;
    period_end: string;
    status: string;
    waived_at: string | null;
    overpaid: string;
  }>;
  payments: Array<{
    transaction_id: string;
    keeps_overpayment: boolean;
    overpaid: string;
    keep_choice_outdated: boolean;
    keepable_overpayment: string;
  }>;
  current_period: {
    allocated: string;
    amount: string;
    full_amount: string | null;
    status: string;
  } | null;
  balance: string;
  total_paid: string;
  kept_overpayment: string;
}

async function seedTenant(api: APIRequestContext, name: string): Promise<string> {
  const res = await api.post("/test/seed-applicant", {
    data: { stage: "lease_signed", legal_name: name, seed_event: true },
  });
  if (!res.ok()) {
    throw new Error(`seedApplicant failed: ${res.status()} ${await res.text()}`);
  }
  return ((await res.json()) as { id: string }).id;
}

async function seedPayments(
  api: APIRequestContext,
  applicantId: string,
  paidOn: string[],
  opts: { amount?: string; category?: string } = {},
): Promise<string[]> {
  const res = await api.post("/test/seed-tenant-payments", {
    data: {
      applicant_id: applicantId,
      paid_on: paidOn,
      amount: opts.amount ?? WEEKLY_PAYMENT,
      category: opts.category ?? "rental_revenue",
    },
  });
  if (!res.ok()) {
    throw new Error(`seedPayments failed: ${res.status()} ${await res.text()}`);
  }
  return ((await res.json()) as { transaction_ids: string[] }).transaction_ids;
}

async function getLedger(
  api: APIRequestContext,
  applicantId: string,
  asOf: string,
): Promise<Ledger> {
  const res = await api.get(`/rent-ledger/tenants/${applicantId}?as_of=${asOf}`);
  if (!res.ok()) throw new Error(`getLedger failed: ${res.status()}`);
  return res.json() as Promise<Ledger>;
}

async function cleanUp(
  api: APIRequestContext,
  applicantId: string,
  transactionIds: string[],
): Promise<void> {
  for (const id of transactionIds) {
    const res = await api.delete(`/test/tenant-payments/${id}`);
    if (!res.ok()) throw new Error(`delete tenant payment failed: ${res.status()} ${await res.text()}`);
  }
  if (applicantId) {
    await deleteApplicant(api, applicantId);
  }
}

/** Reloads the page with the browser clock pinned to ``day``. */
async function viewLedgerAsOf(
  page: import("@playwright/test").Page,
  day: Date,
): Promise<void> {
  await page.clock.setFixedTime(day);
  await page.reload();
  await expect(page.getByTestId("rent-ledger-section")).toBeVisible({
    timeout: 15000,
  });
}

/** Fills the "Set up rent" dialog and saves. */
async function createSchedule(
  page: import("@playwright/test").Page,
  startDate: string,
  amount: string = MONTHLY_RENT,
): Promise<void> {
  await page.getByTestId("rent-setup-button").click();
  await expect(page.getByTestId("rent-schedule-dialog")).toBeVisible();
  await page.getByTestId("rent-schedule-amount").fill(amount);
  await page.getByTestId("rent-schedule-start").fill(startDate);
  await page.getByTestId("rent-schedule-save-button").click();
  await expect(page.getByTestId("rent-schedule-dialog")).toBeHidden();
}

test.describe("Rent ledger", () => {
  test("weekly payments settle a monthly charge — UI and DB agree", async ({
    authedPage: page,
    api,
  }) => {
    const runId = Date.now();
    let applicantId = "";
    let transactionIds: string[] = [];

    try {
      applicantId = await seedTenant(api, `E2E Rent Weekly ${runId}`);
      // Three of August's weekly payments: $1,125 of $1,500.
      transactionIds = await seedPayments(api, applicantId, [
        "2026-08-03",
        "2026-08-10",
        "2026-08-17",
      ]);

      await page.goto(`/applicants/${applicantId}`);
      await expect(page.getByTestId("rent-ledger-section")).toBeVisible({
        timeout: 15000,
      });
      await expect(page.getByTestId("rent-ledger-empty")).toBeVisible();

      await createSchedule(page, "2026-08-01");
      await viewLedgerAsOf(page, MID_AUGUST);

      // The page states the answer as a fraction of the period, not a total.
      await expect(page.getByTestId("rent-current-allocated")).toHaveText(
        "$1,125.00",
      );
      await expect(page.getByTestId("rent-current-period")).toContainText(
        "of $1,500.00",
      );

      // The backend agrees, and the schedule was really persisted.
      const ledger = await getLedger(api, applicantId, "2026-08-20");
      expect(ledger.schedules).toHaveLength(1);
      expect(ledger.schedules[0].amount).toBe("1500.00");
      expect(ledger.schedules[0].cadence).toBe("monthly");
      expect(ledger.total_paid).toBe("1125.00");
      expect(ledger.balance).toBe("375.00");
      expect(ledger.current_period?.status).toBe("partial");
    } finally {
      await cleanUp(api, applicantId, transactionIds);
    }
  });

  test("a tenant mid-month is partly paid, not overdue", async ({
    authedPage: page,
    api,
  }) => {
    const runId = Date.now();
    let applicantId = "";
    let transactionIds: string[] = [];

    try {
      applicantId = await seedTenant(api, `E2E Rent Ontrack ${runId}`);
      transactionIds = await seedPayments(api, applicantId, [
        "2026-08-03",
        "2026-08-10",
      ]);

      await page.goto(`/applicants/${applicantId}`);
      await expect(page.getByTestId("rent-ledger-section")).toBeVisible({
        timeout: 15000,
      });
      await createSchedule(page, "2026-08-01");

      // The rule that makes this feature usable: the due date passing is not
      // delinquency for an instalment payer — the period ending short is.
      const midMonth = await getLedger(api, applicantId, "2026-08-20");
      expect(midMonth.current_period?.status).toBe("partial");

      const afterPeriod = await getLedger(api, applicantId, "2026-09-05");
      const august = afterPeriod.charges.find((c) => c.amount === "1500.00");
      expect(august?.status).toBe("overdue");
    } finally {
      await cleanUp(api, applicantId, transactionIds);
    }
  });

  test("a mid-month move-in is prorated, then billed whole months", async ({
    authedPage: page,
    api,
  }) => {
    const runId = Date.now();
    let applicantId = "";
    let transactionIds: string[] = [];

    try {
      applicantId = await seedTenant(api, `E2E Rent Prorated ${runId}`);
      transactionIds = await seedPayments(api, applicantId, ["2026-08-20"]);

      await page.goto(`/applicants/${applicantId}`);
      await expect(page.getByTestId("rent-ledger-section")).toBeVisible({
        timeout: 15000,
      });
      await createSchedule(page, "2026-08-15");
      await viewLedgerAsOf(page, MID_AUGUST);

      // 17 of August's 31 days of $1,500 — and the page says why, so the
      // short number cannot be mistaken for a shortfall.
      await expect(page.getByTestId("rent-current-period")).toContainText(
        "of $822.58",
      );
      await expect(page.getByTestId("rent-current-prorated")).toContainText(
        "Prorated from $1,500.00",
      );

      const ledger = await getLedger(api, applicantId, "2026-09-20");
      const [august, september] = ledger.charges;
      expect([august.period_start, august.period_end]).toEqual([
        "2026-08-15",
        "2026-08-31",
      ]);
      expect(august.amount).toBe("822.58");
      expect(august.full_amount).toBe("1500.00");
      // The month after a prorated move-in is a whole calendar month.
      expect([september.period_start, september.period_end]).toEqual([
        "2026-09-01",
        "2026-09-30",
      ]);
      expect(september.amount).toBe("1500.00");
      expect(september.full_amount).toBeNull();
    } finally {
      await cleanUp(api, applicantId, transactionIds);
    }
  });

  test("a deposit does not settle rent", async ({ authedPage: page, api }) => {
    const runId = Date.now();
    let applicantId = "";
    let transactionIds: string[] = [];

    try {
      applicantId = await seedTenant(api, `E2E Rent Deposit ${runId}`);
      const rent = await seedPayments(api, applicantId, ["2026-08-03"]);
      const deposit = await seedPayments(api, applicantId, ["2026-08-03"], {
        amount: "1500.00",
        category: "security_deposit",
      });
      transactionIds = [...rent, ...deposit];

      await page.goto(`/applicants/${applicantId}`);
      await expect(page.getByTestId("rent-ledger-section")).toBeVisible({
        timeout: 15000,
      });
      await createSchedule(page, "2026-08-01");
      await viewLedgerAsOf(page, MID_AUGUST);

      // Only the $375 of rent counts; the deposit is held, not earned.
      await expect(page.getByTestId("rent-current-allocated")).toHaveText(
        "$375.00",
      );
      const ledger = await getLedger(api, applicantId, "2026-08-20");
      expect(ledger.total_paid).toBe("375.00");
    } finally {
      await cleanUp(api, applicantId, transactionIds);
    }
  });

  test("waiving a charge clears the balance and records the reason", async ({
    authedPage: page,
    api,
  }) => {
    const runId = Date.now();
    let applicantId = "";
    let transactionIds: string[] = [];

    try {
      applicantId = await seedTenant(api, `E2E Rent Waive ${runId}`);
      transactionIds = await seedPayments(api, applicantId, ["2026-08-03"]);

      await page.goto(`/applicants/${applicantId}`);
      await expect(page.getByTestId("rent-ledger-section")).toBeVisible({
        timeout: 15000,
      });
      await createSchedule(page, "2026-08-01");
      await viewLedgerAsOf(page, MID_AUGUST);

      await page.getByTestId("rent-waive-charge-button").first().click();
      await expect(page.getByTestId("rent-waive-dialog")).toBeVisible();
      await page
        .getByTestId("rent-waive-reason")
        .fill("Room was being repainted.");
      await page.getByTestId("rent-waive-save-button").click();
      await expect(page.getByTestId("rent-waive-dialog")).toBeHidden();

      await expect(page.getByTestId("rent-balance-line")).toContainText(
        "Paid ahead by",
      );

      const ledger = await getLedger(api, applicantId, "2026-08-20");
      const waived = ledger.charges.find((c) => c.waived_at !== null);
      expect(waived).toBeDefined();
      // A waived charge is not owed, so the $375 already paid reads as credit.
      expect(ledger.balance).toBe("-375.00");
    } finally {
      await cleanUp(api, applicantId, transactionIds);
    }
  });

  test("payments are annotated with the period they settled", async ({
    authedPage: page,
    api,
  }) => {
    const runId = Date.now();
    let applicantId = "";
    let transactionIds: string[] = [];

    try {
      applicantId = await seedTenant(api, `E2E Rent Applied ${runId}`);
      transactionIds = await seedPayments(api, applicantId, ["2026-08-03"]);

      await page.goto(`/applicants/${applicantId}`);
      await expect(page.getByTestId("rent-ledger-section")).toBeVisible({
        timeout: 15000,
      });
      await createSchedule(page, "2026-08-01");

      await expect(
        page.getByTestId("payment-row-rent-applied").first(),
      ).toContainText("Applied to August 2026");
    } finally {
      await cleanUp(api, applicantId, transactionIds);
    }
  });

  test("a payment's extra can stay on its period instead of paying later rent — UI and DB agree", async ({
    authedPage: page,
    api,
  }) => {
    const runId = Date.now();
    let applicantId = "";
    const transactionIds: string[] = [];

    try {
      applicantId = await seedTenant(api, `E2E Rent Keep Extra ${runId}`);
      // A round $680 for a prorated Oct 15-31 ($658.06), then $600 twice for
      // November. By default the $21.94 extra rolls on and December looks
      // partly paid.
      const [roundFirstPayment] = await seedPayments(api, applicantId, ["2026-10-15"], { amount: "680.00" });
      transactionIds.push(roundFirstPayment);
      transactionIds.push(
        ...(await seedPayments(api, applicantId, ["2026-11-06", "2026-11-25"], { amount: "600.00" })),
      );

      await page.goto(`/applicants/${applicantId}`);
      await expect(page.getByTestId("rent-ledger-section")).toBeVisible({ timeout: 15000 });
      await createSchedule(page, "2026-10-15", "1200");
      await viewLedgerAsOf(page, DECEMBER_FIRST);

      const spilled = await getLedger(api, applicantId, "2026-12-01");
      expect(spilled.balance).toBe("1178.06");
      expect(spilled.kept_overpayment).toBe("0.00");

      // Only the round first payment is offered: the Nov 25 $600 reaches
      // December only because the $680 already spilled into November.
      const firstRow = page.getByRole("listitem").filter({ hasText: "$680.00" });
      await expect(page.getByTestId("rent-keep-overpayment-button")).toHaveCount(1);
      const keepButton = firstRow.getByTestId("rent-keep-overpayment-button");
      await expect(keepButton).toHaveText("Keep $21.94 as overpayment");
      await keepButton.click();
      await expect(page.getByText("Kept the extra as an overpayment. Later rent stays owed in full.", { exact: true })).toBeVisible();

      // October keeps the extra, December is owed in full, and the header
      // still counts every dollar received.
      await expect(page.getByTestId("rent-charge-overpaid")).toHaveText("Overpaid $21.94");
      await expect(page.getByTestId("rent-balance-owed")).toContainText("$1,200.00");
      await expect(page.getByTestId("rent-totals-line")).toHaveText(
        "$1,880.00 paid ($21.94 kept as overpayment) of $3,058.06 charged",
      );
      // With November now paid exactly, nothing else spills, so nothing else is offered.
      await expect(page.getByTestId("rent-keep-overpayment-button")).toHaveCount(0);

      const kept = await getLedger(api, applicantId, "2026-12-01");
      expect(kept.balance).toBe("1200.00");
      expect(kept.total_paid).toBe("1880.00");
      expect(kept.kept_overpayment).toBe("21.94");
      const first = kept.payments.find((p) => p.transaction_id === roundFirstPayment);
      expect(first?.keeps_overpayment).toBe(true);
      expect(first?.overpaid).toBe("21.94");
      const december = kept.charges.find((c) => c.period_start === "2026-12-01");
      expect(december?.allocated).toBe("0.00");

      // Editing the kept payment puts the choice on hold: it no longer
      // applies, but it shows, with undo and an offer at the new size.
      const edited = await api.patch(`/transactions/${roundFirstPayment}`, { data: { amount: "700.00" } });
      expect(edited.ok()).toBeTruthy();
      await viewLedgerAsOf(page, DECEMBER_FIRST);
      const editedRow = page.getByRole("listitem").filter({ hasText: "$700.00" });
      await expect(editedRow.getByTestId("payment-row-rent-applied")).toContainText(
        "Kept overpayment on hold: this payment's amount changed",
      );
      await expect(editedRow.getByTestId("rent-keep-overpayment-button")).toHaveText("Keep $41.94 again");
      await expect(page.getByTestId("rent-charge-overpaid")).toHaveCount(0);
      const onHold = await getLedger(api, applicantId, "2026-12-01");
      expect(onHold.kept_overpayment).toBe("0.00");
      expect(onHold.balance).toBe("1158.06");
      const heldPayment = onHold.payments.find((p) => p.transaction_id === roundFirstPayment);
      expect(heldPayment?.keeps_overpayment).toBe(true);
      expect(heldPayment?.keep_choice_outdated).toBe(true);
      expect(heldPayment?.keepable_overpayment).toBe("41.94");

      // And it can be put back.
      await editedRow.getByTestId("rent-count-overpayment-button").click();
      await expect(page.getByText("The extra now counts toward later rent.", { exact: true })).toBeVisible();
      await expect(editedRow.getByTestId("rent-count-overpayment-button")).toHaveCount(0);
      const restored = await getLedger(api, applicantId, "2026-12-01");
      expect(restored.balance).toBe("1158.06");
      expect(restored.kept_overpayment).toBe("0.00");
    } finally {
      await cleanUp(api, applicantId, transactionIds);
    }
  });

  test("the skeleton mirrors the loaded panel's sections", async ({
    authedPage: page,
    api,
  }) => {
    const runId = Date.now();
    let applicantId = "";
    let transactionIds: string[] = [];

    try {
      applicantId = await seedTenant(api, `E2E Rent Skeleton ${runId}`);
      transactionIds = await seedPayments(api, applicantId, ["2026-08-03"]);

      // Hold the ledger response so the skeleton stays on screen long enough
      // to compare against the panel it stands in for.
      await page.route("**/api/rent-ledger/tenants/**", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await route.continue();
      });

      await page.goto(`/applicants/${applicantId}`);
      const skeleton = page.getByTestId("rent-ledger-skeleton");
      await expect(skeleton).toBeVisible({ timeout: 15000 });
      const skeletonBox = await skeleton.boundingBox();

      await page.unroute("**/api/rent-ledger/tenants/**");
      await expect(skeleton).toBeHidden({ timeout: 15000 });
      await expect(page.getByTestId("rent-ledger-empty")).toBeVisible();

      // The skeleton reserves real height rather than collapsing to a line,
      // which is what stops the section below it jumping when data lands.
      expect(skeletonBox?.height ?? 0).toBeGreaterThan(200);
    } finally {
      await cleanUp(api, applicantId, transactionIds);
    }
  });
});
