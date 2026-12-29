/**
 * No-backend E2E for the payoff calculator's layout: the skeleton matches the
 * loaded sections, one column on a phone and two from ``lg``, no sideways
 * scroll, and 44px touch targets.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { ORG_ID, plantAuth, stubWorkspaceShell } from "./fixtures/mockSession";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { MIN_TOUCH_TARGET } from "@platform/ui/test-support/constants/minTouchTarget";
import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";

const LOAN: Mortgage = {
  id: "00000000-0000-0000-0000-0000000000f1",
  user_id: "00000000-0000-0000-0000-000000000001",
  organization_id: ORG_ID,
  property_id: "00000000-0000-0000-0000-0000000000e1",
  property_name: "E2E Peerless with a rather long property name that has to truncate",
  source_document_id: null,
  lender: "E2E Credit Union",
  account_number: null,
  current_balance_cents: 28_088_880,
  statement_date: "2026-08-01",
  original_principal_cents: null,
  interest_rate: "8.250",
  rate_type: "arm",
  fixed_until: "2035-02-01",
  maturity_date: null,
  term_months: null,
  monthly_principal_cents: 30_156,
  monthly_interest_cents: 193_111,
  monthly_escrow_cents: 87_081,
  notes: null,
  created_at: "2026-08-01T00:00:00Z",
  updated_at: "2026-08-01T00:00:00Z",
};

const LIST = {
  items: [
    LOAN,
    { ...LOAN, id: "00000000-0000-0000-0000-0000000000f3", interest_rate: "3.000" },
    { ...LOAN, id: "00000000-0000-0000-0000-0000000000f2", interest_rate: null, rate_type: "fixed" },
  ],
  total: 3,
  has_more: false,
};

async function box(page: Page, testId: string) {
  const bounds = await page.getByTestId(testId).boundingBox();
  if (bounds === null) throw new Error(`${testId} has no box`);
  return bounds;
}

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page, { answer: "empty" });
  await plantAuth(page);
  await stubWorkspaceShell(page, "owner");
  await page.route("**/api/transactions/attribution-review-queue*", (route) =>
    route.fulfill(json({ items: [], total: 0, pending_count: 0 })),
  );
});

test("the skeleton has the loaded page's sections", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/mortgages?*", async (route) => {
    await held;
    await route.fulfill(json(LIST));
  });

  await page.goto("/mortgages/payoff");
  const skeleton = page.getByTestId("payoff-loading");
  await expect(skeleton).toBeVisible({ timeout: 15000 });
  await expect(skeleton.locator(".bg-card")).toHaveCount(4);
  release();

  await expect(page.getByTestId("payoff-result")).toBeVisible();
  await expect(page.getByTestId("payoff-which-first")).toBeVisible();
  await expect(page.getByTestId("payoff-before-you-pay")).toBeVisible();
});

test("one column on a phone, inputs beside results on a desktop, with 44px targets", async ({ page }) => {
  await page.route("**/api/mortgages?*", (route) => route.fulfill(json(LIST)));

  for (const size of [
    { width: 375, height: 800 },
    { width: 768, height: 900 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/mortgages/payoff?extra=200");
    await expect(page.getByTestId("payoff-interest-saved")).toBeVisible({ timeout: 15000 });
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflows, `horizontal overflow at ${size.width}px`).toBe(false);

    const select = await box(page, "payoff-loan-select");
    const result = await box(page, "payoff-result");
    if (size.width >= 1024) expect(result.x).toBeGreaterThan(select.x + select.width);
    else expect(result.y).toBeGreaterThan(select.y + select.height);

    for (const testId of ["payoff-loan-select", "payoff-extra-input", "payoff-reset-button", `payoff-row-${LOAN.id}`]) {
      expect((await box(page, testId)).height, `${testId} at ${size.width}px`).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    }
  }
});
