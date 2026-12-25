import { MONTHLY_EXPENSES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/monthlyExpensesMessages";
import type { MonthlyExpenseCategory } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expense-category";
import type { MonthlyExpensesQuery } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expenses-query";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { MIN_TOUCH_TARGET, ProgressBar, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { MONTHLY_EXPENSES_SCREEN_MESSAGES as MESSAGES } from "../../constants/monthlyExpenses";
import FitMoney from "../money/FitMoney";
import { spokenBalance } from "../money/moneySpeech";
import MonthlyExpenseCategoryDetail from "./MonthlyExpenseCategoryDetail";

interface MonthlyExpenseCategoryRowProps {
  category: MonthlyExpenseCategory;
  currency: string;
  query: MonthlyExpensesQuery;
}

/** One heading: what it costs a month and its share; opens to the payments behind it. */
export default function MonthlyExpenseCategoryRow({ category, currency, query }: MonthlyExpenseCategoryRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const average = formatAccountBalance(category.average_cents, currency);
  const share = MSG.shareOf(category.share_percent);

  return (
    <View style={{ gap: spacing.sm }} testID="monthly-expense-category">
      <Pressable
        accessibilityHint={isOpen ? MESSAGES.closeCategory : MESSAGES.openCategory}
        accessibilityLabel={MESSAGES.categorySummary(category.label, spokenBalance(category.average_cents, currency), category.share_percent)}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen((was) => !was)}
        style={{ minHeight: MIN_TOUCH_TARGET, gap: spacing.xs, justifyContent: "center" }}
        testID="monthly-expense-category-toggle"
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.md }}>
          <Text style={{ flexShrink: 1, color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }}>{category.label}</Text>
          <FitMoney style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }} testID="monthly-expense-category-average">{average}</FitMoney>
        </View>
        <ProgressBar accessibilityLabel={MESSAGES.shareBar(category.label)} completed={category.share_percent} total={100} valueText={share} />
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{`${share} · average ${MSG.perMonth}`}</Text>
      </Pressable>
      {isOpen ? <MonthlyExpenseCategoryDetail label={category.label} query={query} /> : null}
    </View>
  );
}
