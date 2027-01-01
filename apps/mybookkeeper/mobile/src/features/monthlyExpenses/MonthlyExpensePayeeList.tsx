import { MONTHLY_EXPENSES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/monthlyExpensesMessages";
import type { MonthlyExpensePayee } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expense-payee";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { LoadMoreFooter, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { MONTHLY_EXPENSE_PAYEES_LOAD_MORE, MONTHLY_EXPENSE_PAYEES_PAGE } from "../../constants/monthlyExpenses";
import FitMoney from "../money/FitMoney";
import { spokenBalance } from "../money/moneySpeech";
import { useShowMore } from "@mybookkeeper/api-client/hooks/useShowMore";

interface MonthlyExpensePayeeListProps {
  payees: readonly MonthlyExpensePayee[];
  currency: string;
}

/** Each payee's total under the heading, who got the most first. */
export default function MonthlyExpensePayeeList({ payees, currency }: MonthlyExpensePayeeListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { shown, count, total, hasMore, showMore } = useShowMore(payees, MONTHLY_EXPENSE_PAYEES_PAGE);
  return (
    <View style={{ gap: spacing.sm }} testID="monthly-expense-payees">
      <Text accessibilityRole="header" style={{ color: colors.mutedForeground, fontSize: fontSize.xs, fontWeight: "600", textTransform: "uppercase" }}>{MSG.payeesTitle}</Text>
      {shown.map((payee) => (
        <View
          accessibilityLabel={`${payee.payee}, ${MSG.paymentCount(payee.transaction_count)}, ${spokenBalance(payee.total_cents, currency)}`}
          accessible
          key={payee.payee}
          style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.md }}
          testID="monthly-expense-payee"
        >
          <View style={{ flexShrink: 1 }}>
            <Text style={{ color: colors.foreground, fontSize: fontSize.sm, fontWeight: "600" }}>{payee.payee}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{MSG.paymentCount(payee.transaction_count)}</Text>
          </View>
          <FitMoney style={{ color: colors.foreground, fontSize: fontSize.sm, fontWeight: "600" }}>{formatAccountBalance(payee.total_cents, currency)}</FitMoney>
        </View>
      ))}
      {hasMore ? <LoadMoreFooter isError={false} isLoading={false} messages={MONTHLY_EXPENSE_PAYEES_LOAD_MORE} onLoadMore={showMore} shown={count} total={total} /> : null}
    </View>
  );
}
