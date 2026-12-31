/**
 * No-backend E2E: previewing a crafted DOCX on a lease, in a real browser with
 * the browser build of mammoth and the rendered image policy. Runs under
 * playwright.layout.config.ts.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import type { SignedLeaseDetail } from "@mybookkeeper/api-client/types/lease/signed-lease-detail";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { plantAuth, stubWorkspaceShell } from "./fixtures/mockSession";
import { APPLICANT_DETAIL, APPLICANT_ID } from "./fixtures/mockApplicant";
import { DRAFT_LEASE, LEASE_ID } from "./fixtures/mockLease";
import { BOLD_TEXT, SCRIPT_LINK_TEXT, WEB_LINK_TEXT, WEB_LINK_URL, buildCraftedDocx } from "../fixtures/crafted-docx";
import { renderedImgPolicies } from "../fixtures/rendered-img-policy";

const ATTACHMENT_ID = "00000000-0000-0000-0000-0000000000a1";
const DOCX_URL = "https://storage.myfreeapps.org/bucket/lease.docx?X-Amz-Signature=test";

const LEASE: SignedLeaseDetail = {
  ...DRAFT_LEASE,
  attachments: [
    {
      id: ATTACHMENT_ID,
      lease_id: LEASE_ID,
      filename: "lease.docx",
      storage_key: "lease.docx",
      content_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      size_bytes: 2048,
      kind: "rendered_original",
      uploaded_by_user_id: DRAFT_LEASE.user_id,
      uploaded_at: "2026-11-01T00:00:00Z",
      presigned_url: DOCX_URL,
      is_available: true,
      is_locked: false,
    },
  ],
};

test("a DOCX preview keeps its formatting and picture and drops the script link", async ({ page }) => {
  const [imgPolicy] = renderedImgPolicies();
  const policy = imgPolicy.replace("{$DOMAIN}", "myfreeapps.org");
  const docx = Buffer.from(await buildCraftedDocx());

  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.fallback();
    const response = await route.fetch();
    return route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": policy } });
  });
  await plantAuth(page);
  await stubUnmatchedApi(page, { answer: "empty" });
  await stubWorkspaceShell(page, "admin");
  await page.route(new RegExp(`/api/applicants/${APPLICANT_ID}$`), (route) => route.fulfill(json(APPLICANT_DETAIL)));
  await page.route(new RegExp(`/api/signed-leases/${LEASE_ID}$`), (route) => route.fulfill(json(LEASE)));
  await page.route(DOCX_URL, (route) =>
    route.fulfill({ body: docx, headers: { "access-control-allow-origin": "*" } }),
  );

  await page.goto(`/leases/${LEASE_ID}`);
  await page.getByTestId("lease-tab-files").click();
  await page.getByTestId(`lease-attachment-preview-${ATTACHMENT_ID}`).click();

  const preview = page.getByTestId("attachment-viewer-docx-content");
  await expect(preview.locator("strong")).toHaveText(BOLD_TEXT);
  await expect(preview.getByRole("link", { name: WEB_LINK_TEXT })).toHaveAttribute("href", WEB_LINK_URL);
  await expect(preview.getByText(SCRIPT_LINK_TEXT)).toBeVisible();
  await expect(preview.locator('[href^="javascript:" i]')).toHaveCount(0);
  await expect(preview.locator("img")).toHaveAttribute("src", /^data:image\/png;base64,/);
  await expect(preview.locator("img")).toHaveJSProperty("naturalWidth", 1);

  // The policy really is in force: a picture from any other https host is refused.
  const blocked = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener("securitypolicyviolation", (event) => resolve(event.violatedDirective), { once: true });
        new Image().src = "https://elsewhere.example/picture.png";
      }),
  );
  expect(blocked).toBe("img-src");
});
