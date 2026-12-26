import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import MoneyRow from "../money/MoneyRow";
import { plainHint } from "../money/moneyHint";

interface BudgetUncategorizedRowProps {
  cents: number;
  currency: string;
}

/** Personal spending with no category, counted in the month's total. It has nothing to open. */
export default function BudgetUncategorizedRow({ cents, currency }: BudgetUncategorizedRowProps) {
  return <MoneyRow cents={cents} currency={currency} hint={plainHint(MSG.uncategorizedHint)} isLabelStrong label={MSG.uncategorized} testID="budget-uncategorized" />;
}
