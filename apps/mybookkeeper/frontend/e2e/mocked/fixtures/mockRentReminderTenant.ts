/**
 * A lease-signed tenant's page with everything but its rent reminder answered:
 * signed in as the owner, the applicant, screening, and an empty rent ledger.
 * Each spec routes the rent-reminder endpoints it is about.
 */
import type { Page } from "@playwright/test";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { plantAuth, stubWorkspaceShell } from "./mockSession";
import { stubNoSignedLeases } from "./emptyLists";
import { APPLICANT_DETAIL, APPLICANT_ID, SCREENING_ELIGIBLE, SCREENING_PROVIDERS } from "./mockApplicant";

const EMPTY_LEDGER = {
  applicant_id: APPLICANT_ID,
  as_of: "2026-11-21",
  schedules: [],
  charges: [],
  payments: [],
  current_period: null,
  total_charged: "0.00",
  total_paid: "0.00",
  kept_overpayment: "0.00",
  balance: "0.00",
  unapplied_credit: "0.00",
};

export async function stubRentReminderTenant(page: Page): Promise<void> {
  await plantAuth(page);
  await stubUnmatchedApi(page, { answer: "empty" });
  await stubWorkspaceShell(page, "owner");
  await stubNoSignedLeases(page);
  await page.route(new RegExp(`/api/applicants/${APPLICANT_ID}$`), (route) =>
    route.fulfill(json({ ...APPLICANT_DETAIL, stage: "lease_signed" })),
  );
  await page.route(new RegExp(`/api/applicants/${APPLICANT_ID}/screening/eligibility$`), (route) =>
    route.fulfill(json(SCREENING_ELIGIBLE)),
  );
  await page.route(new RegExp(`/api/applicants/${APPLICANT_ID}/screening/providers$`), (route) =>
    route.fulfill(json(SCREENING_PROVIDERS)),
  );
  await page.route(new RegExp(`/api/rent-ledger/tenants/${APPLICANT_ID}`), (route) =>
    route.fulfill(json(EMPTY_LEDGER)),
  );
}
