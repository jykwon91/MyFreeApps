import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import type { BudgetMonth } from "@mybookkeeper/api-client/types/budget/budget-month";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../../constants/budget";
import HomeCard from "../home/HomeCard";
import MoneyRow from "../money/MoneyRow";
import BudgetBar from "./BudgetBar";
import { overBudgetCount } from "./budgetSummaryWords";

interface BudgetSummaryProps {
  budget: BudgetMonth;
}

/** The month at a glance: what was budgeted, spent, and what's left, or by how much it's over, in words. */
export default function BudgetSummary({ budget }: BudgetSummaryProps) {
  const { colors, fontSize } = useTheme();
  const { totals, currency } = budget;
  const over = overBudgetCount(budget);

  return (
    <HomeCard testID="budget-summary" title={MESSAGES.totalsTitle}>
      {totals.budgeted_cents === null ? (
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }} testID="budget-no-budgets">{MSG.noBudgetTotal}</Text>
      ) : (
        <MoneyRow cents={totals.budgeted_cents} currency={currency} label={MSG.budgeted} testID="budget-total-budgeted" />
      )}
      <MoneyRow cents={totals.spent_cents} currency={currency} isEmphasised label={MSG.spent} testID="budget-total-spent" />
      {totals.remaining_cents === null ? null : (
        <MoneyRow
          cents={totals.is_over_budget ? -totals.remaining_cents : totals.remaining_cents}
          currency={currency}
          label={totals.is_over_budget ? MESSAGES.overBy : MSG.left}
          testID="budget-total-left"
        />
      )}
      {over === 0 ? null : (
        <Text style={{ color: colors.foreground, fontSize: fontSize.sm }} testID="budget-over-count">{MESSAGES.overBudgetCategories(over)}</Text>
      )}
      {totals.percent_used === null ? null : <BudgetBar isOver={totals.is_over_budget} name={MSG.pageTitle} percent={totals.percent_used} />}
    </HomeCard>
  );
}
