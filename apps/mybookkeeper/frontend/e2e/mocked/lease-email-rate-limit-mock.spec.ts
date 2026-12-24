/**
 * No-backend E2E: past the lease email allowance, "Email to tenant" says how long to wait and keeps the
 * dialog open, so the host can try again without picking the files again. Runs under playwright.layout.config.ts.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { toastAboveModal } from "@platform/ui/test-support/toast";
import type { SignedLeaseDetail } from "@mybookkeeper/api-client/types/lease/signed-lease-detail";
import { plantAuth, stubWorkspaceShell } from "./fixtures/mockSession";
import { APPLICANT_DETAIL, APPLICANT_ID } from "./fixtures/mockApplicant";
import { DRAFT_LEASE, LEASE_ID } from "./fixtures/mockLease";

const SIGNED_LEASE: SignedLeaseDetail = {
  ...DRAFT_LEASE,
  status: "signed",
  attachments: [
    {
      id: "00000000-0000-0000-0000-0000000000e1",
      lease_id: LEASE_ID,
      filename: "Signed lease.pdf",
      storage_key: "leases/signed.pdf",
      content_type: "application/pdf",
      size_bytes: 1024,
      kind: "signed_lease",
      uploaded_by_user_id: DRAFT_LEASE.user_id,
      uploaded_at: "2026-11-02T00:00:00Z",
      presigned_url: null,
      is_available: true,
      is_locked: true,
    },
  ],
};

async function openLease(page: Page, sends: number[]): Promise<void> {
  await plantAuth(page);
  await stubUnmatchedApi(page, { answer: "empty" });
  await stubWorkspaceShell(page, "owner");
  await page.route(new RegExp(`/api/applicants/${APPLICANT_ID}$`), (route) =>
    route.fulfill(json({ ...APPLICANT_DETAIL, has_contact_email: true })),
  );
  await page.route(new RegExp(`/api/signed-leases/${LEASE_ID}$`), (route) => route.fulfill(json(SIGNED_LEASE)));
  await page.route(new RegExp(`/api/signed-leases/${LEASE_ID}/email-tenant$`), (route) => {
    sends.push(1);
    const refused = json({ detail: { code: "lease_email_rate_limited", retry_after_seconds: 1830 } }, 429);
    return route.fulfill({ ...refused, headers: { "Retry-After": "1830" } });
  });
  await page.goto(`/leases/${LEASE_ID}`);
}

test("past the allowance, the email says how long to wait and the dialog stays open", async ({ page }) => {
  const sends: number[] = [];
  await openLease(page, sends);

  await page.getByTestId("lease-email-tenant-button").click();
  await page.getByTestId("email-lease-attachments-send").click();

  await expect(toastAboveModal(page, "That's a lot of lease emails in the last hour. Try again in about 31 minutes.")).toBeVisible();
  await expect(page.getByTestId("email-lease-attachments-dialog")).toBeVisible();
  await expect(page.getByTestId("email-lease-attachments-send")).toBeEnabled();
  expect(sends).toHaveLength(1);
});
