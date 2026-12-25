import { PERSONAL_FINANCES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import type { PersonalFinancesMonth } from "@mybookkeeper/api-client/types/personal-finances/personal-finances-month";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PERSONAL_FINANCES_SCREEN_MESSAGES as MESSAGES } from "../../constants/personalFinances";
import { monthName } from "../../lib/localDate";
import MoneyRow from "../money/MoneyRow";
import { spokenBalance } from "../money/moneySpeech";

interface PersonalFinancesMonthDetailProps {
  month: PersonalFinancesMonth;
  currency: string;
}

/** The tapped month's income, expenses (with the loan part) and net: what the website shows in the chart's tooltip. */
export default function PersonalFinancesMonthDetail({ month, currency }: PersonalFinancesMonthDetailProps) {
  const { colors, spacing, fontSize } = useTheme();
  const loans = month.mortgages_loans_cents;
  return (
    <View style={{ gap: spacing.xs }} testID="personal-finances-month-detail">
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }}>{monthName(month.month, "long")}</Text>
      <MoneyRow cents={month.income_cents} currency={currency} label={MSG.income} testID="personal-finances-month-income" />
      <MoneyRow
        cents={month.expenses_cents}
        currency={currency}
        hint={loans > 0 ? { shown: MSG.ofWhichLoans(formatAccountBalance(loans, currency)), spoken: MSG.ofWhichLoans(spokenBalance(loans, currency)) } : undefined}
        label={MSG.totalExpenses}
        testID="personal-finances-month-expenses"
      />
      <MoneyRow cents={month.net_cents} currency={currency} isEmphasised label={MSG.net} testID="personal-finances-month-net" />
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{MESSAGES.closeMonth}</Text>
    </View>
  );
}
