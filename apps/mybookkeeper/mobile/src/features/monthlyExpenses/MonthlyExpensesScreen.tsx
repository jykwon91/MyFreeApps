import { CASH_FLOW_DEFAULT_SCOPE } from "@mybookkeeper/api-client/constants/budget";
import { MONTHLY_EXPENSE_DEFAULT_RANGE } from "@mybookkeeper/api-client/constants/monthlyExpenses";
import { useGetMonthlyExpensesQuery } from "@mybookkeeper/api-client/store/budgetApi";
import type { MonthlyExpensesQuery } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expenses-query";
import { EmptyState, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { useState } from "react";
import { ScrollView } from "react-native";
import { MONEY_VIEWS_MESSAGES } from "../../constants/moneyViews";
import { MONTHLY_EXPENSES_SCREEN_MESSAGES as MESSAGES } from "../../constants/monthlyExpenses";
import MonthlyExpensesBody from "./MonthlyExpensesBody";
import MonthlyExpensesControls from "./MonthlyExpensesControls";
import MonthlyExpensesSkeleton from "./MonthlyExpensesSkeleton";

const FIRST_QUERY: MonthlyExpensesQuery = { range: MONTHLY_EXPENSE_DEFAULT_RANGE, scope: CASH_FLOW_DEFAULT_SCOPE };

/** The average full month of spending, where it goes and the payments behind each heading. */
export default function MonthlyExpensesScreen() {
  const { spacing } = useTheme();
  const [query, setQuery] = useState<MonthlyExpensesQuery>(FIRST_QUERY);
  const expenses = useGetMonthlyExpensesQuery(query);
  const { refresh, refreshControl } = useRefresh(async () => {
    await expenses.refetch();
  }, expenses.error);

  // currentData, never data: data keeps the last choice's answer, which would sit under the new choice's name.
  const data = expenses.currentData;
  const hasFailed = Boolean(expenses.error) && !data;
  const isLoading = !data && !hasFailed;

  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      testID="monthly-expenses-screen"
    >
      <StaleDataBanner isShown={Boolean(expenses.error && data)} />
      <MonthlyExpensesControls onChange={(change) => setQuery((current) => ({ ...current, ...change }))} value={query} />
      {isLoading ? <MonthlyExpensesSkeleton /> : null}
      {hasFailed ? (
        <EmptyState
          action={{ label: MONEY_VIEWS_MESSAGES.tryAgain, loadingText: MONEY_VIEWS_MESSAGES.retrying, isLoading: expenses.isFetching, onPress: refresh }}
          body={MESSAGES.loadFailedBody}
          heading={MESSAGES.loadFailedHeading}
        />
      ) : null}
      {data ? <MonthlyExpensesBody expenses={data} query={query} /> : null}
    </ScrollView>
  );
}
