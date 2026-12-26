import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import type { BudgetLine } from "@mybookkeeper/api-client/types/budget/budget-line";
import type { BudgetMonth } from "@mybookkeeper/api-client/types/budget/budget-month";
import { EmptyState, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../../constants/budget";
import HomeCard from "../home/HomeCard";
import BudgetLineRow from "./BudgetLineRow";
import BudgetSummary from "./BudgetSummary";
import BudgetUncategorizedRow from "./BudgetUncategorizedRow";

interface BudgetBodyProps {
  budget: BudgetMonth;
  /** False for a viewer: rows only read, and the empty state has no way to add. */
  canEdit: boolean;
  onEdit: (line: BudgetLine) => void;
  onAddCategory: () => void;
}

/** The totals, then every category; with no category and no spending there is nothing to budget, and the empty state says how to start. */
export default function BudgetBody({ budget, canEdit, onEdit, onAddCategory }: BudgetBodyProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (budget.lines.length === 0 && budget.uncategorized_spent_cents === 0) {
    return <EmptyState action={canEdit ? { label: MSG.emptyAction, onPress: onAddCategory } : undefined} body={canEdit ? MSG.empty : MESSAGES.emptyForViewer} heading={MESSAGES.emptyHeading} />;
  }

  return (
    <View style={{ gap: spacing.lg }} testID="budget-body">
      <BudgetSummary budget={budget} />
      <HomeCard testID="budget-categories" title={MESSAGES.categoriesTitle}>
        {budget.lines.map((line) => (
          <BudgetLineRow canEdit={canEdit} currency={budget.currency} key={line.spending_category_id} line={line} onEdit={onEdit} />
        ))}
        {budget.uncategorized_spent_cents === 0 ? null : <BudgetUncategorizedRow cents={budget.uncategorized_spent_cents} currency={budget.currency} />}
      </HomeCard>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{MSG.howItCounts}</Text>
    </View>
  );
}
