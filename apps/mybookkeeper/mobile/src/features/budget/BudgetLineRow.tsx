import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import type { BudgetLine } from "@mybookkeeper/api-client/types/budget/budget-line";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../../constants/budget";
import MoneyRow from "../money/MoneyRow";
import { moneyRowLabel } from "../money/moneyRowLabel";
import BudgetBar from "./BudgetBar";
import { budgetLineHint } from "./budgetLineHint";

interface BudgetLineRowProps {
  line: BudgetLine;
  currency: string;
  /** A viewer can't change a budget, so for them the row only reads. */
  canEdit: boolean;
  /** Opens the budget editor; an archived category can't be budgeted again, so it has none. */
  onEdit: (line: BudgetLine) => void;
}

/** One category: what was spent against its budget in words and a bar. A live category opens its budget to set or change. */
export default function BudgetLineRow({ line, currency, canEdit, onEdit }: BudgetLineRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const hint = budgetLineHint(line, currency);
  const hasBudget = line.budget_cents !== null;
  const isEditable = canEdit && !line.is_archived;
  const content = (
    <View style={{ gap: spacing.xs }}>
      <MoneyRow cents={line.spent_cents} currency={currency} hint={hint} isLabelStrong label={line.name} testID={`budget-line-${line.spending_category_id}-row`} />
      {hasBudget && line.percent_used !== null ? <BudgetBar isOver={line.is_over_budget} name={line.name} percent={line.percent_used} /> : null}
      {isEditable ? (
        <Text style={{ color: colors.primary, fontSize: fontSize.sm, fontWeight: "600" }}>{hasBudget ? MSG.editBudget : MSG.setBudget}</Text>
      ) : null}
    </View>
  );

  if (!isEditable) return <View testID={`budget-line-${line.spending_category_id}`}>{content}</View>;
  return (
    <Pressable
      accessibilityHint={MESSAGES.editHint}
      accessibilityLabel={moneyRowLabel(line.name, line.spent_cents, currency, hint)}
      accessibilityRole="button"
      onPress={() => onEdit(line)}
      style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}
      testID={`budget-line-${line.spending_category_id}`}
    >
      {/* The row's own label is already on the button; reading its parts again would make a screen reader stop twice. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{content}</View>
    </Pressable>
  );
}
