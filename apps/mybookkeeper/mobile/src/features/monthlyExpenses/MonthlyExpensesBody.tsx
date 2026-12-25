import { MONTHLY_EXPENSES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/monthlyExpensesMessages";
import type { MonthlyExpenses } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expenses";
import type { MonthlyExpensesQuery } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expenses-query";
import { EmptyState, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MONTHLY_EXPENSES_SCREEN_MESSAGES as MESSAGES } from "../../constants/monthlyExpenses";
import { monthName } from "../../lib/localDate";
import HomeCard from "../home/HomeCard";
import MoneyRow from "../money/MoneyRow";
import CashBasisNote from "../moneyViews/CashBasisNote";
import MonthlyExpenseCategoryRow from "./MonthlyExpenseCategoryRow";

interface MonthlyExpensesBodyProps {
  expenses: MonthlyExpenses;
  /** The months and money on screen, so an opened heading lists the same payments. */
  query: MonthlyExpensesQuery;
}

/** The average first, then where it goes, then each month. The total is the server's, which is the sum of the months listed. */
export default function MonthlyExpensesBody({ expenses, query }: MonthlyExpensesBodyProps) {
  const { spacing } = useTheme();
  const { currency } = expenses;
  const newestFirst = [...expenses.months].reverse();
  return (
    <View style={{ gap: spacing.lg }} testID="monthly-expenses-body">
      <CashBasisNote bankHistoryStart={expenses.bank_history_start} />
      <HomeCard testID="monthly-expenses-totals">
        <MoneyRow cents={expenses.average_cents} currency={currency} isEmphasised label={MSG.averagePerMonth} testID="monthly-expenses-average" />
        <MoneyRow cents={expenses.total_cents} currency={currency} label={MSG.totalOver(expenses.months.length)} testID="monthly-expenses-total" />
      </HomeCard>
      {expenses.categories.length === 0 ? (
        <EmptyState body={MESSAGES.emptyBody} heading={MESSAGES.emptyHeading} />
      ) : (
        <HomeCard testID="monthly-expenses-breakdown" title={MSG.breakdownTitle}>
          {expenses.categories.map((category) => (
            <MonthlyExpenseCategoryRow category={category} currency={currency} key={category.label} query={query} />
          ))}
        </HomeCard>
      )}
      <HomeCard testID="monthly-expenses-months" title={MSG.monthsTitle}>
        {newestFirst.map((month) => (
          <MoneyRow cents={month.total_cents} currency={currency} key={month.month} label={monthName(month.month, "long")} testID={`monthly-expenses-month-${month.month}`} />
        ))}
      </HomeCard>
    </View>
  );
}
