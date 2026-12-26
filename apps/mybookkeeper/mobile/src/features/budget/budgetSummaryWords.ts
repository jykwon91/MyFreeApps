import type { BudgetMonth } from "@mybookkeeper/api-client/types/budget/budget-month";
import { formatMonthLong } from "@mybookkeeper/api-client/utils/monthText";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../../constants/budget";

/** How many categories the server marks over budget; nothing is worked out on the phone. */
export function overBudgetCount(budget: BudgetMonth): number {
  return budget.lines.filter((line) => line.is_over_budget).length;
}

/** What a screen reader says after the month changes: the month, then how it stands, or that it couldn't load (no `budget`). */
export function budgetMonthAnnouncement(month: string, budget: BudgetMonth | undefined): string {
  const name = formatMonthLong(month);
  if (!budget) return `${name}, ${MESSAGES.monthCouldntLoad}`;
  if (budget.lines.length === 0 && budget.uncategorized_spent_cents === 0) return `${name}, ${MESSAGES.nothingToBudget}`;
  const over = overBudgetCount(budget);
  return `${name}, ${over === 0 ? MESSAGES.nothingOver : MESSAGES.overBudgetCategories(over)}`;
}
