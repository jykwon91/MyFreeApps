/**
 * No-backend E2E for who RequireOrg sends to the first-time tax questions.
 *
 * Fully mocks the API via page.route(), so it runs under playwright.layout.config.ts
 * in the `frontend-layout-e2e` CI job.
 *
 * Verifies:
 *   - An owner or admin of a workspace that hasn't answered them lands on /onboarding.
 *   - A user or viewer, whom the server won't let answer them, opens the app instead,
 *     and the tax profile isn't even read for them.
 *   - Once answered, an owner opens the app.
 */
import type { OrgRole } from "@mybookkeeper/api-client/types/organization/OrgRole";
import type { TaxProfile } from "@mybookkeeper/api-client/types/tax-profile/TaxProfile";
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { ORG_ID, plantAuth, stubWorkspaceShell } from "./fixtures/mockSession";

function profile(onboardingCompleted: boolean): TaxProfile {
  return {
    id: "00000000-0000-0000-0000-000000000011",
    organization_id: ORG_ID,
    tax_situations: [],
    dependents_count: 0,
    onboarding_completed: onboardingCompleted,
  };
}

/** Opens / as `role`; returns how many times the tax profile was read. */
async function openAs(page: Page, role: OrgRole, onboardingCompleted: boolean): Promise<() => number> {
  let reads = 0;
  await plantAuth(page);
  await stubUnmatchedApi(page, { answer: "empty" });
  await stubWorkspaceShell(page, role);
  await page.route("**/api/tax-profile", (route) => {
    reads += 1;
    return route.fulfill(json(profile(onboardingCompleted)));
  });
  await page.goto("/");
  return () => reads;
}

test.describe("Who is sent to the first-time tax questions", () => {
  for (const role of ["owner", "admin"] as const) {
    test(`an ${role} of an unanswered workspace lands on them`, async ({ page }) => {
      await openAs(page, role, false);
      await expect(page).toHaveURL(/\/onboarding$/);
      await expect(page.getByText("Step 1 of 3")).toBeVisible();
    });
  }

  for (const role of ["user", "viewer"] as const) {
    test(`a ${role} of an unanswered workspace opens the app instead`, async ({ page }) => {
      const reads = await openAs(page, role, false);
      await expect(page.getByRole("navigation").first()).toBeVisible();
      await expect(page).not.toHaveURL(/\/onboarding/);
      expect(reads()).toBe(0);
    });
  }

  test("an owner of an answered workspace opens the app", async ({ page }) => {
    await openAs(page, "owner", true);
    await expect(page.getByRole("navigation").first()).toBeVisible();
    await expect(page).not.toHaveURL(/\/onboarding/);
  });
});
