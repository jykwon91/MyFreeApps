import { MONTHLY_EXPENSE_RANGES } from "@mybookkeeper/api-client/constants/monthlyExpenses";
import { MONTHLY_EXPENSES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/monthlyExpensesMessages";
import type { MonthlyExpensesQuery } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expenses-query";
import { SegmentedControl, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { MONTHLY_EXPENSES_SCREEN_MESSAGES as MESSAGES } from "../../constants/monthlyExpenses";
import ScopeControl from "../moneyViews/ScopeControl";

interface MonthlyExpensesControlsProps {
  value: MonthlyExpensesQuery;
  /** Only the picked field, so a change can't carry a stale value for the other. */
  onChange: (change: Partial<MonthlyExpensesQuery>) => void;
}

/** How many full months are averaged, and which money. */
export default function MonthlyExpensesControls({ value, onChange }: MonthlyExpensesControlsProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID="monthly-expenses-controls">
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.pageSubtitle}</Text>
      <SegmentedControl
        accessibilityLabel={MSG.rangeLabel}
        onChange={(range) => onChange({ range })}
        segments={MONTHLY_EXPENSE_RANGES.map((option) => ({ value: option.key, label: option.label, accessibilityLabel: MESSAGES.rangeSpoken[option.key] }))}
        value={value.range}
      />
      <ScopeControl onChange={(scope) => onChange({ scope })} value={value.scope} />
    </View>
  );
}
