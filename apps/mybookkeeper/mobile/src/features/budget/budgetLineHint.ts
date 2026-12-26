import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import type { BudgetLine } from "@mybookkeeper/api-client/types/budget/budget-line";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../../constants/budget";
import type { MoneyHint } from "../../types/MoneyHint";
import { spokenBalance } from "../money/moneySpeech";

/** The line's budget, what is left or by how much it is over, and any refunds, worded with `money` writing each amount. */
function budgetLineWords(line: BudgetLine, money: (cents: number) => string): string {
  const refunded = line.refunded_cents > 0 ? MSG.refunded(money(line.refunded_cents)) : null;
  const archived = line.is_archived ? MSG.archived : null;
  if (line.budget_cents === null || line.remaining_cents === null) return [archived, MSG.noBudget, refunded].filter(Boolean).join(" · ");
  const status = line.is_over_budget ? MSG.over(money(-line.remaining_cents)) : MSG.remaining(money(line.remaining_cents));
  return [archived, MESSAGES.ofBudget(money(line.budget_cents)), status, refunded].filter(Boolean).join(" · ");
}

/** The line under a category's spent amount: printed with symbols, spoken with amounts in words ("minus" for a negative). */
export function budgetLineHint(line: BudgetLine, currency: string): MoneyHint {
  return {
    shown: budgetLineWords(line, (cents) => formatAccountBalance(cents, currency)),
    spoken: budgetLineWords(line, (cents) => spokenBalance(cents, currency)),
  };
}
