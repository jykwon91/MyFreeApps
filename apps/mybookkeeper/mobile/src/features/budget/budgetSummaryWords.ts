import type { BudgetMonth } from "@mybookkeeper/api-client/types/budget/budget-month";
import { formatMonthLong } from "@mybookkeeper/api-client/utils/monthText";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../../constants/budget";
import { spokenBalance } from "../money/moneySpeech";

/** How many categories the server marks over budget; nothing is worked out on the phone. */
export function overBudgetCount(budget: BudgetMonth): number {
  return budget.lines.filter((line) => line.is_over_budget).length;
}

/** The month's standing as the totals card states it. The server's spent total also holds unbudgeted and uncategorized spending, so the month can be over with no category over. */
function totalsStanding(budget: BudgetMonth): string {
  const { totals, currency } = budget;
  if (totals.remaining_cents === null) return MESSAGES.announceNoBudgets(spokenBalance(totals.spent_cents, currency));
  if (totals.is_over_budget) return MESSAGES.announceOverBy(spokenBalance(-totals.remaining_cents, currency));
  return MESSAGES.announceLeft(spokenBalance(totals.remaining_cents, currency));
}

/** What a screen reader says after the month changes: the month, how its totals stand and how many categories are over, or that it couldn't load (no `budget`). */
export function budgetMonthAnnouncement(month: string, budget: BudgetMonth | undefined): string {
  const name = formatMonthLong(month);
  if (!budget) return `${name}, ${MESSAGES.monthCouldntLoad}`;
  if (budget.lines.length === 0 && budget.uncategorized_spent_cents === 0) return `${name}, ${MESSAGES.nothingToBudget}`;
  const over = overBudgetCount(budget);
  const detail = over === 0 ? "" : `, ${MESSAGES.overBudgetCategories(over)}`;
  return `${name}, ${totalsStanding(budget)}${detail}`;
}
