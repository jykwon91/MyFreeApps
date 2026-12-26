import { aBudgetMonth } from "../test-support/budgetServer";
import { budgetMonthAnnouncement } from "../src/features/budget/budgetSummaryWords";

const MONTH = "2026-12";
const NO_BUDGETS = { budgeted_cents: null, remaining_cents: null, percent_used: null, is_over_budget: false };

function announce(totals: Partial<ReturnType<typeof aBudgetMonth>["totals"]>): string {
  const base = aBudgetMonth({ lines: [], uncategorized_spent_cents: 100 });
  return budgetMonthAnnouncement(MONTH, { ...base, totals: { ...base.totals, ...totals } });
}

describe("what a month change says", () => {
  it("says no budgets are set, and what was spent", () => {
    expect(announce({ ...NO_BUDGETS, spent_cents: 12_050 })).toBe("December 2026, no budgets set, 120 dollars and 50 cents spent");
  });

  it("says no budgets are set when nothing was spent either", () => {
    expect(announce({ ...NO_BUDGETS, spent_cents: 0 })).toBe("December 2026, no budgets set, 0 dollars spent");
  });

  it("says a refund-only month's negative spending as minus", () => {
    expect(announce({ ...NO_BUDGETS, spent_cents: -2_500 })).toBe("December 2026, no budgets set, minus 25 dollars spent");
  });

  it("says nothing is left, not over, when spending is exactly the budget", () => {
    expect(announce({ budgeted_cents: 10_000, spent_cents: 10_000, remaining_cents: 0, percent_used: 100, is_over_budget: false })).toBe("December 2026, 0 dollars left");
  });
});
