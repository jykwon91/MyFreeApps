import { test, expect, type APIRequestContext } from "./fixtures/auth";
import { createProperty, deleteProperty } from "./fixtures/seed-data";

/**
 * The payoff calculator against the real backend: two recorded loans, reached
 * from the Mortgages page, tried with extra money, and left as they were.
 */

interface SeedLoan {
  rate: string;
  balanceCents: number;
  principalCents: number;
  interestCents: number;
}

async function createMortgage(api: APIRequestContext, propertyId: string, loan: SeedLoan): Promise<string> {
  const res = await api.post("/mortgages", {
    data: {
      property_id: propertyId,
      rate_type: "fixed",
      interest_rate: loan.rate,
      current_balance_cents: loan.balanceCents,
      statement_date: "2026-08-01",
      monthly_principal_cents: loan.principalCents,
      monthly_interest_cents: loan.interestCents,
    },
  });
  if (!res.ok()) throw new Error(`createMortgage failed: ${res.status()} ${await res.text()}`);
  return (await res.json()).id;
}

test.describe("Mortgage payoff calculator", () => {
  test("shows what extra principal saves, keeps it in the URL, and saves nothing", async ({ authedPage: page, api }) => {
    const runId = Date.now();
    const propertyIds: string[] = [];
    const mortgageIds: string[] = [];

    try {
      for (const name of [`E2E Payoff High ${runId}`, `E2E Payoff Low ${runId}`]) {
        const property = await createProperty(api, { name });
        propertyIds.push(property.id as string);
      }
      // A rate no other spec seeds, so this loan is the one the page opens on.
      mortgageIds.push(
        await createMortgage(api, propertyIds[0], {
          rate: "24.000",
          balanceCents: 10_000_000,
          principalCents: 5_000,
          interestCents: 200_000,
        }),
      );
      mortgageIds.push(
        await createMortgage(api, propertyIds[1], {
          rate: "2.990",
          balanceCents: 10_000_000,
          principalCents: 17_000,
          interestCents: 24_917,
        }),
      );
      const [highId, lowId] = mortgageIds;

      await page.goto("/mortgages");
      await page.getByTestId("payoff-calculator-link").click();
      await expect(page).toHaveURL(/\/mortgages\/payoff$/);
      await expect(page.getByTestId("payoff-loan-select")).toHaveValue(highId);
      await expect(page.getByTestId("payoff-enter-amount")).toBeVisible();

      await page.getByTestId("payoff-extra-input").fill("200");
      await expect(page.getByTestId("payoff-interest-saved")).toHaveText(/^\$[\d,]+$/);
      await expect(page).toHaveURL(/extra=200/);

      // All loans together: the higher rate is the one to start with.
      await expect(page.getByTestId(`payoff-row-${highId}`)).toContainText("Best");
      await expect(page.getByTestId(`payoff-row-${highId}`)).toContainText("Debt-free");

      await page.getByTestId(`payoff-row-${lowId}`).click();
      await expect(page.getByTestId("payoff-loan-select")).toHaveValue(lowId);
      const saved = await page.getByTestId("payoff-interest-saved").textContent();

      // The URL alone brings the same result back.
      await page.reload();
      await expect(page.getByTestId("payoff-loan-select")).toHaveValue(lowId);
      await expect(page.getByTestId("payoff-interest-saved")).toHaveText(saved ?? "");

      // A figure typed over the loan changes the answer and is never stored.
      await page.getByTestId("payoff-balance-input").fill("50000");
      await expect(page.getByTestId("payoff-interest-saved")).not.toHaveText(saved ?? "");
      const stored = await api.get(`/mortgages/${lowId}`);
      expect((await stored.json()).current_balance_cents).toBe(10_000_000);
      await page.getByTestId("payoff-reset-button").click();
      await expect(page.getByTestId("payoff-interest-saved")).toHaveText(saved ?? "");

      await page.getByRole("link", { name: "Back to mortgages" }).click();
      await expect(page).toHaveURL(/\/mortgages$/);
    } finally {
      for (const id of mortgageIds) await api.delete(`/mortgages/${id}`).catch(() => {});
      for (const id of propertyIds) await deleteProperty(api, id);
    }
  });
});
