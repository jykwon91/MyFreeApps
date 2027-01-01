import { MONTHLY_EXPENSES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/monthlyExpensesMessages";
import { useGetMonthlyExpenseCategoryQuery } from "@mybookkeeper/api-client/store/budgetApi";
import type { MonthlyExpensesQuery } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expenses-query";
import { LoadingRegion, SectionError, Skeleton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { MONEY_VIEWS_MESSAGES } from "../../constants/moneyViews";
import MonthlyExpensePayeeList from "./MonthlyExpensePayeeList";
import MonthlyExpensePaymentList from "./MonthlyExpensePaymentList";

interface MonthlyExpenseCategoryDetailProps {
  label: string;
  query: MonthlyExpensesQuery;
}

/** The payments counted under one heading, and who got how much. Loaded when the heading opens, for the months and money on screen. */
export default function MonthlyExpenseCategoryDetail({ label, query }: MonthlyExpenseCategoryDetailProps) {
  const { colors, spacing, fontSize } = useTheme();
  const detail = useGetMonthlyExpenseCategoryQuery({ ...query, label });
  const data = detail.currentData;

  if (!data && !detail.isError) {
    return (
      <LoadingRegion label={MSG.detailLoading(label)} style={{ gap: spacing.sm }} testID="monthly-expense-detail-skeleton">
        <Skeleton height={16} width="60%" />
        <Skeleton height={16} />
        <Skeleton height={16} />
      </LoadingRegion>
    );
  }
  if (!data) {
    return <SectionError message={MSG.detailLoadFailed} onRetry={() => void detail.refetch()} retryLabel={MONEY_VIEWS_MESSAGES.tryAgain} retryingLabel={MONEY_VIEWS_MESSAGES.retrying} />;
  }
  if (data.transactions.length === 0) {
    return <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }} testID="monthly-expense-detail-empty">{MSG.detailEmpty}</Text>;
  }
  return (
    <View style={{ gap: spacing.md }} testID="monthly-expense-detail">
      <MonthlyExpensePayeeList currency={data.currency} payees={data.payees} />
      <MonthlyExpensePaymentList currency={data.currency} transactions={data.transactions} />
    </View>
  );
}
