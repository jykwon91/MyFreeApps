import { test, expect, type APIRequestContext } from "./fixtures/auth";
import { deleteApplicant } from "./fixtures/applicants";
import { deleteSignedLease } from "./fixtures/signed-leases";

/**
 * Choosing which of a lease's files go in the tenant email.
 *
 * Real email is never sent: the API cases are all refused before anything is
 * queued, and the UI case fulfils the request in the browser, so it never
 * reaches the backend.
 */

interface LeaseView {
  attachments: Array<{ id: string; kind: string; filename: string }>;
}

async function seedId(api: APIRequestContext, path: string, data: Record<string, unknown>): Promise<string> {
  const res = await api.post(path, { data });
  if (!res.ok()) throw new Error(`${path} failed: ${res.status()} ${await res.text()}`);
  return ((await res.json()) as { id: string }).id;
}

async function seedLease(
  api: APIRequestContext,
  applicantId: string,
  attachments: Array<{ filename: string; kind: string; stored?: boolean }>,
) {
  return seedId(api, "/test/seed-signed-lease", { applicant_id: applicantId, kind: "imported", status: "signed", attachments });
}

async function attachmentIdByKind(api: APIRequestContext, leaseId: string, kind: string): Promise<string> {
  const res = await api.get(`/signed-leases/${leaseId}`);
  const found = ((await res.json()) as LeaseView).attachments.find((a) => a.kind === kind);
  if (!found) throw new Error(`no ${kind} attachment on ${leaseId}`);
  return found.id;
}

test.describe("Lease — email attachment picker", () => {
  test("the API refuses another lease's file, a file that is never emailed, and an empty list", async ({ api }) => {
    const runId = Date.now();
    const created: { leases: string[]; applicants: string[] } = { leases: [], applicants: [] };
    try {
      const applicantId = await seedId(api, "/test/seed-applicant", {
        legal_name: `E2E Picker API ${runId}`, stage: "lead", contact_email: `picker-${runId}@example.com`,
      });
      created.applicants.push(applicantId);
      const leaseId = await seedLease(api, applicantId, [
        { filename: "lease.pdf", kind: "signed_lease" },
        { filename: "inspection.pdf", kind: "move_in_inspection" },
      ]);
      const otherId = await seedLease(api, applicantId, [{ filename: "other.pdf", kind: "signed_lease" }]);
      created.leases.push(leaseId, otherId);

      const foreign = await attachmentIdByKind(api, otherId, "signed_lease");
      const inspection = await attachmentIdByKind(api, leaseId, "move_in_inspection");
      const url = `/signed-leases/${leaseId}/email-tenant`;

      const foreignResp = await api.post(url, { data: { attachment_ids: [foreign] } });
      expect(foreignResp.status()).toBe(422);
      expect(((await foreignResp.json()) as { detail: string }).detail).toContain("don't belong to this lease");

      const ineligibleResp = await api.post(url, { data: { attachment_ids: [inspection] } });
      expect(ineligibleResp.status()).toBe(422);
      expect(((await ineligibleResp.json()) as { detail: string }).detail).toContain("can't be emailed");

      expect((await api.post(url, { data: { attachment_ids: [] } })).status()).toBe(422);
    } finally {
      for (const id of created.leases) await deleteSignedLease(api, id);
      for (const id of created.applicants) await deleteApplicant(api, id);
    }
  });

  test("the dialog starts with every file checked and sends only the ones left checked", async ({ authedPage: page, api }) => {
    const runId = Date.now();
    let applicantId = "";
    let leaseId = "";
    try {
      applicantId = await seedId(api, "/test/seed-applicant", {
        legal_name: `E2E Picker UI ${runId}`, stage: "lead", contact_email: `picker-ui-${runId}@example.com`,
      });
      leaseId = await seedLease(api, applicantId, [
        { filename: "old-lease.pdf", kind: "signed_lease", stored: true },
        { filename: "new-addendum.pdf", kind: "rendered_original", stored: true },
        { filename: "inspection.pdf", kind: "move_in_inspection", stored: true },
      ]);
      const oldId = await attachmentIdByKind(api, leaseId, "signed_lease");
      const addendumId = await attachmentIdByKind(api, leaseId, "rendered_original");

      const sent: unknown[] = [];
      await page.route(`**/signed-leases/${leaseId}/email-tenant`, async (route) => {
        sent.push(route.request().postDataJSON());
        await route.fulfill({ status: 202, contentType: "application/json", body: JSON.stringify({ queued: true }) });
      });

      await page.goto(`/leases/${leaseId}`);
      await page.getByTestId("lease-email-tenant-button").click();
      await expect(page.getByTestId("email-lease-attachments-dialog")).toBeVisible();
      await expect(page.getByTestId(`email-lease-attachment-${oldId}`)).toBeChecked();
      await expect(page.getByTestId(`email-lease-attachment-${addendumId}`)).toBeChecked();
      await expect(page.getByTestId("email-lease-attachments-list").getByRole("checkbox")).toHaveCount(2);

      await page.getByTestId(`email-lease-attachment-${oldId}`).uncheck();
      await page.getByTestId("email-lease-attachments-send").click();

      await expect(page.getByText("Email queued")).toBeVisible();
      await expect(page.getByTestId("email-lease-attachments-dialog")).toBeHidden();
      expect(sent).toEqual([{ attachment_ids: [addendumId] }]);
    } finally {
      if (leaseId) await deleteSignedLease(api, leaseId);
      if (applicantId) await deleteApplicant(api, applicantId);
    }
  });
});
