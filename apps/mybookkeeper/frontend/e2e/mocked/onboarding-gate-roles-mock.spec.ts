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
 *   - While an owner's profile is on its way they see the workspace skeleton, never the app;
 *     a profile that can't be read lets them in.
 *   - Typing /onboarding opens it only for whom RequireOrg would send there: a finished owner
 *     or a viewer lands on / instead.
 *   - From the questions, which have no sidebar, they can sign out, or switch to another
 *     workspace: one that's answered opens the app.
 */
import type { OrgRole } from "@mybookkeeper/api-client/types/organization/OrgRole";
import type { TaxProfile } from "@mybookkeeper/api-client/types/tax-profile/TaxProfile";
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { ORG_ID, plantAuth, stubWorkspaceShell, workspaceOf } from "./fixtures/mockSession";

const ANSWERED_ORG_ID = "00000000-0000-0000-0000-000000000020";

function profile(onboardingCompleted: boolean, organizationId: string = ORG_ID): TaxProfile {
  return {
    id: "00000000-0000-0000-0000-000000000011",
    organization_id: organizationId,
    tax_situations: [],
    dependents_count: 0,
    onboarding_completed: onboardingCompleted,
  };
}

/** Opens `path` (/ by default) as `role`; returns how many times the tax profile was read. */
async function openAs(page: Page, role: OrgRole, onboardingCompleted: boolean, path = "/"): Promise<() => number> {
  let reads = 0;
  await plantAuth(page);
  await stubUnmatchedApi(page, { answer: "empty" });
  await stubWorkspaceShell(page, role);
  await page.route("**/api/tax-profile", (route) => {
    reads += 1;
    return route.fulfill(json(profile(onboardingCompleted)));
  });
  await page.goto(path);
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

test.describe("While an owner's tax profile is on its way", () => {
  test("they see the workspace skeleton, not the app, until it says they're set up", async ({ page }) => {
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    await plantAuth(page);
    await stubUnmatchedApi(page, { answer: "empty" });
    await stubWorkspaceShell(page, "owner");
    await page.route("**/api/tax-profile", async (route) => {
      await answered;
      await route.fulfill(json(profile(true)));
    });
    await page.goto("/");

    await expect(page.getByLabel("Loading your workspace…")).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);

    answer();
    await expect(page.getByRole("navigation").first()).toBeVisible();
    await expect(page).not.toHaveURL(/\/onboarding/);
  });

  test("a profile that can't be read lets them into the app", async ({ page }) => {
    await plantAuth(page);
    await stubUnmatchedApi(page, { answer: "empty" });
    await stubWorkspaceShell(page, "owner");
    await page.route("**/api/tax-profile", (route) => route.fulfill({ status: 500, body: "" }));
    await page.goto("/");

    await expect(page.getByRole("navigation").first()).toBeVisible();
    await expect(page).not.toHaveURL(/\/onboarding/);
  });
});

test.describe("Typing /onboarding", () => {
  test("an owner of an answered workspace lands on the app, so the answers can't be overwritten", async ({ page }) => {
    await openAs(page, "owner", true, "/onboarding");
    await expect(page).not.toHaveURL(/\/onboarding/);
    await expect(page.getByRole("navigation").first()).toBeVisible();
  });

  test("a viewer lands on the app, since the server won't take their answers", async ({ page }) => {
    const reads = await openAs(page, "viewer", false, "/onboarding");
    await expect(page).not.toHaveURL(/\/onboarding/);
    await expect(page.getByRole("navigation").first()).toBeVisible();
    expect(reads()).toBe(0);
  });

  test("an owner of an unanswered workspace gets the questions", async ({ page }) => {
    await openAs(page, "owner", false, "/onboarding");
    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByText("Step 1 of 3")).toBeVisible();
  });
});

test.describe("The way out of the first-time tax questions", () => {
  test("signing out from them goes to sign-in", async ({ page }) => {
    await openAs(page, "owner", false);
    await page.getByTestId("onboarding-sign-out").click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("main")).toBeVisible();
  });

  test("there's no switch with only the one workspace", async ({ page }) => {
    await openAs(page, "owner", false);
    await expect(page.getByTestId("onboarding-sign-out")).toBeVisible();
    await expect(page.getByTestId("onboarding-switch-workspace")).toHaveCount(0);
  });

  test("switching to an answered workspace opens the app", async ({ page }) => {
    await plantAuth(page);
    await stubUnmatchedApi(page, { answer: "empty" });
    await stubWorkspaceShell(page, "owner");
    await page.route("**/api/organizations", (route) =>
      route.fulfill(json([workspaceOf(ORG_ID, "Test Workspace", "owner"), workspaceOf(ANSWERED_ORG_ID, "Answered Workspace", "owner")])),
    );
    await page.route("**/api/tax-profile", (route) => {
      const organizationId = route.request().headers()["x-organization-id"];
      return route.fulfill(json(profile(organizationId === ANSWERED_ORG_ID, organizationId)));
    });
    await page.goto("/");
    await expect(page).toHaveURL(/\/onboarding$/);

    await page.getByTestId("onboarding-switch-workspace").click();
    await page.getByRole("menuitem", { name: /Answered Workspace/ }).click();

    await expect(page.getByRole("navigation").first()).toBeVisible();
    await expect(page).not.toHaveURL(/\/onboarding/);
    await expect(page.getByRole("region", { name: "Notifications" }).getByText("You're now in Answered Workspace.")).toBeVisible();
  });
});
