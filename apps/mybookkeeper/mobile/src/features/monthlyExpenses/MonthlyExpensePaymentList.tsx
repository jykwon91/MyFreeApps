import { MONTHLY_EXPENSES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/monthlyExpensesMessages";
import type { MonthlyExpenseTransaction } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expense-transaction";
import { expenseAccountLabel } from "@mybookkeeper/api-client/utils/expenseAccountLabel";
import { formatAccountBalance, formatAccountDate } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { LoadMoreFooter, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { MONTHLY_EXPENSE_PAYMENTS_LOAD_MORE, MONTHLY_EXPENSE_PAYMENTS_PAGE } from "../../constants/monthlyExpenses";
import FitMoney from "../money/FitMoney";
import { spokenBalance } from "../money/moneySpeech";
import { useShowMore } from "@mybookkeeper/api-client/hooks/useShowMore";

interface MonthlyExpensePaymentListProps {
  transactions: readonly MonthlyExpenseTransaction[];
  currency: string;
}

/** Every payment under the heading, newest first, a page at a time. */
export default function MonthlyExpensePaymentList({ transactions, currency }: MonthlyExpensePaymentListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { shown, count, total, hasMore, showMore } = useShowMore(transactions, MONTHLY_EXPENSE_PAYMENTS_PAGE);
  return (
    <View style={{ gap: spacing.sm }} testID="monthly-expense-payments">
      <Text accessibilityRole="header" style={{ color: colors.mutedForeground, fontSize: fontSize.xs, fontWeight: "600", textTransform: "uppercase" }}>
        {`${MSG.paymentsTitle} · ${MSG.paymentCount(transactions.length)}`}
      </Text>
      {shown.map((payment) => {
        const account = expenseAccountLabel(payment) ?? MSG.noAccount;
        return (
          <View
            accessibilityLabel={[payment.payee, spokenBalance(payment.amount_cents, currency), formatAccountDate(payment.date), account, payment.description].filter(Boolean).join(", ")}
            accessible
            key={payment.id}
            style={{ gap: spacing.xs }}
            testID="monthly-expense-payment"
          >
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.md }}>
              <Text style={{ flexShrink: 1, color: colors.foreground, fontSize: fontSize.sm, fontWeight: "600" }}>{payment.payee}</Text>
              <FitMoney style={{ color: colors.foreground, fontSize: fontSize.sm, fontWeight: "600" }}>{formatAccountBalance(payment.amount_cents, currency)}</FitMoney>
            </View>
            <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{`${formatAccountDate(payment.date)} · ${account}`}</Text>
            {payment.description ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{payment.description}</Text> : null}
          </View>
        );
      })}
      {hasMore ? <LoadMoreFooter isError={false} isLoading={false} messages={MONTHLY_EXPENSE_PAYMENTS_LOAD_MORE} onLoadMore={showMore} shown={count} total={total} /> : null}
    </View>
  );
}
