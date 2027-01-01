import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { useGetBudgetMonthQuery } from "@mybookkeeper/api-client/store/budgetApi";
import { monthOf } from "@mybookkeeper/api-client/utils/monthText";
import { EmptyState, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text } from "react-native";
import { BUDGET_ROUTES, BUDGET_SCREEN_MESSAGES as MESSAGES } from "../../constants/budget";
import { MONEY_VIEWS_MESSAGES } from "../../constants/moneyViews";
import { useChangeAnnouncement } from "../shell/useChangeAnnouncement";
import { useWriteAccess } from "../workspace/useWriteAccess";
import BudgetAmountSheet from "./BudgetAmountSheet";
import BudgetBody from "./BudgetBody";
import BudgetMonthNav from "./BudgetMonthNav";
import BudgetSkeleton from "./BudgetSkeleton";
import { budgetMonthAnnouncement } from "./budgetSummaryWords";

/** A month's budget per personal spending category against what was spent: the month first, then the totals and every category, each opening its budget. */
export default function BudgetScreen() {
  const { colors, spacing, fontSize } = useTheme();
  const access = useWriteAccess();
  const canWrite = access === "allowed";
  const currentMonth = monthOf(new Date());
  const [month, setMonth] = useState(currentMonth);
  // The id, not the line: the sheet reads the line from the month on screen, so a refresh can't leave it holding a stale one.
  const [editingId, setEditingId] = useState<string | null>(null);
  const budget = useGetBudgetMonthQuery(month);
  const { refresh, refreshControl } = useRefresh(async () => {
    await budget.refetch();
  }, budget.error);

  // currentData, never data: data keeps the last month's answer, which would sit under the new month's name.
  const data = budget.currentData;
  const hasFailed = Boolean(budget.error) && !data;
  const isLoading = !data && !hasFailed;
  const announceChangeTo = useChangeAnnouncement(month, data, hasFailed, budgetMonthAnnouncement);
  const editing = data?.lines.find((line) => line.spending_category_id === editingId);

  function changeMonth(next: string): void {
    announceChangeTo(next);
    setMonth(next);
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
        testID="budget-screen"
      >
        <StaleDataBanner isShown={Boolean(budget.error && data)} />
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.pageSubtitle}</Text>
        <BudgetMonthNav currentMonth={currentMonth} month={month} onChange={changeMonth} />
        {isLoading ? <BudgetSkeleton /> : null}
        {hasFailed ? (
          <EmptyState
            action={{ label: MONEY_VIEWS_MESSAGES.tryAgain, loadingText: MONEY_VIEWS_MESSAGES.retrying, isLoading: budget.isFetching, onPress: refresh }}
            body={MESSAGES.loadFailedBody}
            heading={MESSAGES.loadFailedHeading}
          />
        ) : null}
        {data ? <BudgetBody budget={data} access={access} onAddCategory={() => router.push(BUDGET_ROUTES.spendingCategories)} onEdit={(line) => setEditingId(line.spending_category_id)} /> : null}
      </ScrollView>
      {/* Beside the page, not inside its ScrollView: inside it the first tap on Save only closes the keyboard. */}
      {canWrite && data && editing ? <BudgetAmountSheet key={editing.spending_category_id} line={editing} month={data.month} onClose={() => setEditingId(null)} /> : null}
    </>
  );
}
