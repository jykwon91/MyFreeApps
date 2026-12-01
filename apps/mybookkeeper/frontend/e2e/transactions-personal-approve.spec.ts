/**
 * Bulk approve on the Transactions page for rows with no property: personal spending is
 * never filed under a property, so it approves; business spending still needs one, so
 * it stays pending. Seeds one of each through the API into an organization of its own,
 * and checks the table and the server after the click.
 */
import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import { seededOrg } from "./fixtures/seeded-org";
import { createTransaction, deleteTransaction } from "./fixtures/seed-data";

const org = seededOrg("personal-approve");

const PERSONAL_VENDOR = "E2E Personal Coffee";
const BUSINESS_VENDOR = "E2E Business Supplies";

interface ListedTransaction {
  id: string;
  status: string;
  property_id: string | null;
  transaction_scope: string;
}

async function fetchTransaction(api: APIRequestContext, id: string): Promise<ListedTransaction> {
  const res = await api.get("/transactions");
  expect(res.ok(), await res.text()).toBe(true);
  const found = ((await res.json()) as ListedTransaction[]).find((t) => t.id === id);
  if (!found) throw new Error(`transaction ${id} is not listed`);
  return found;
}

function row(page: Page, vendor: string) {
  return page.locator("tbody tr").filter({ hasText: vendor });
}

/** The bulk bar's own Approve button: each row has an Approve button of its own too. */
function bulkApprove(page: Page) {
  return page.getByText(/^\d+ selected$/).locator("..").getByRole("button", { name: "Approve", exact: true });
}

test.describe("Bulk approve without a property", () => {
  let personalId: string;
  let businessId: string;

  test.beforeEach(async ({ page }) => {
    personalId = (await createTransaction(org().api, { vendor: PERSONAL_VENDOR, amount: "4.50", transaction_scope: "personal" })).id;
    businessId = (await createTransaction(org().api, { vendor: BUSINESS_VENDOR, amount: "80.00", transaction_scope: "business" })).id;
    await org().signIn(page);
    await page.goto("/transactions");
    await expect(row(page, PERSONAL_VENDOR)).toContainText("Pending");
    await expect(row(page, BUSINESS_VENDOR)).toContainText("Pending");
    await expect(row(page, PERSONAL_VENDOR).getByTitle("Approve")).toBeVisible();
    await expect(row(page, BUSINESS_VENDOR).getByTitle("Approve")).toHaveCount(0);
  });

  test.afterEach(async () => {
    // Both are deleted even if the first delete fails.
    const results = await Promise.allSettled([
      deleteTransaction(org().api, personalId),
      deleteTransaction(org().api, businessId),
    ]);
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed.length) throw new Error(failed.map((r) => String(r.reason)).join("; "));
  });

  test("approves the personal row and leaves the business one pending", async ({ page }) => {
    await row(page, PERSONAL_VENDOR).locator("input[type='checkbox']").check();
    await row(page, BUSINESS_VENDOR).locator("input[type='checkbox']").check();
    await expect(page.getByText("2 selected", { exact: true })).toBeVisible();

    await bulkApprove(page).click();

    await expect(page.getByText("1 approved", { exact: true })).toBeVisible();
    await expect(row(page, PERSONAL_VENDOR).getByTitle("Approved")).toBeVisible();
    await expect(row(page, BUSINESS_VENDOR)).toContainText("Pending");

    expect(await fetchTransaction(org().api, personalId)).toMatchObject({
      status: "approved", property_id: null, transaction_scope: "personal",
    });
    expect(await fetchTransaction(org().api, businessId)).toMatchObject({
      status: "pending", property_id: null, transaction_scope: "business",
    });
  });

  test("a business row alone has nothing to approve in bulk", async ({ page }) => {
    await row(page, BUSINESS_VENDOR).locator("input[type='checkbox']").check();
    await expect(page.getByText("1 selected", { exact: true })).toBeVisible();

    await expect(bulkApprove(page)).toHaveCount(0);
    expect((await fetchTransaction(org().api, businessId)).status).toBe("pending");
  });
});
