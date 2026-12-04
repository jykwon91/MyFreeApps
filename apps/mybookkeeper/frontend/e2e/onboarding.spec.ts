import { test, expect } from "./fixtures/auth";
import { seededOrg } from "./fixtures/seeded-org";

// The shared E2E organization has answered the tax questions, so it's sent past
// the wizard. These tests need an owner who hasn't, and never finish it.
const org = seededOrg("onboarding", undefined, { onboarded: false });

test.beforeEach(async ({ page }) => {
  await org().signIn(page);
  await page.goto("/onboarding");
  await expect(page.getByRole("heading", { name: "MyBookkeeper" })).toBeVisible({ timeout: 10000 });
});

test.describe("Onboarding wizard — layout", () => {
  test("renders the wizard with step indicator", async ({ page }) => {
    await expect(page.getByText("Step 1 of 3")).toBeVisible();
    await expect(page.getByText("Your situation")).toBeVisible();
  });

  test("Next button is disabled until a tax situation is selected", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  test("Back button is not visible on step 1", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Back" })).not.toBeVisible();
  });
});

test.describe("Onboarding wizard — step navigation", () => {
  test("selecting a tax situation enables Next and advances to step 2", async ({ page }) => {
    // Step 1: select a tax situation
    await page.getByRole("button", { name: /Rental Properties/ }).click();
    const nextBtn = page.getByRole("button", { name: "Next" });
    await expect(nextBtn).toBeEnabled();
    await nextBtn.click();

    // Step 2: filing status
    await expect(page.getByText("Step 2 of 3")).toBeVisible();
    await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
  });

  test("Back button returns to previous step with state preserved", async ({ page }) => {
    // Step 1: select something
    const rental = page.getByRole("button", { name: /Rental Properties/ });
    await rental.click();
    await page.getByRole("button", { name: "Next" }).click();

    // Step 2: go back
    await expect(page.getByText("Step 2 of 3")).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();

    // Back on step 1 — the selection is still there
    await expect(page.getByText("Step 1 of 3")).toBeVisible();
    await expect(rental).toHaveAttribute("aria-pressed", "true");
  });

  test("navigating through all 3 steps shows Finish setup on last step", async ({ page }) => {
    // Step 1: tax situation
    await page.getByRole("button", { name: /Rental Properties/ }).click();
    await page.getByRole("button", { name: "Next" }).click();

    // Step 2: filing status
    await expect(page.getByText("Step 2 of 3")).toBeVisible();
    await page.getByRole("radiogroup", { name: "Filing status" }).getByRole("radio").first().click();
    await page.getByRole("button", { name: "Next" }).click();

    // Step 3: dependents
    await expect(page.getByText("Step 3 of 3")).toBeVisible();
    await expect(page.getByRole("button", { name: "Finish setup" })).toBeVisible();
  });
});
