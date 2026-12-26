import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { useGetBudgetMonthQuery } from "@mybookkeeper/api-client/store/budgetApi";
import { monthOf } from "@mybookkeeper/api-client/utils/monthText";
import { EmptyState, StaleDataBanner, useAnnouncement, useRefresh, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text } from "react-native";
import { BUDGET_ROUTES, BUDGET_SCREEN_MESSAGES as MESSAGES } from "../../constants/budget";
import { MONEY_VIEWS_MESSAGES } from "../../constants/moneyViews";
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
  // The month a change just moved to, until it has been read out: said once per change, never on opening, and not again when saving or a refresh changes its figures.
  const [monthToAnnounce, setMonthToAnnounce] = useState<string | null>(null);
  // `count` makes the same words read again: going to a month still loading and straight back to the one before has the same text.
  const [announcement, setAnnouncement] = useState<{ words: string | undefined; count: number }>({ words: undefined, count: 0 });
  // A month that failed, until its retry gives an answer, which is read out like a month change.
  const [failedMonth, setFailedMonth] = useState<string | null>(null);
  const budget = useGetBudgetMonthQuery(month);
  const { refresh, refreshControl } = useRefresh(async () => {
    await budget.refetch();
  }, budget.error);

  // currentData, never data: data keeps the last month's answer, which would sit under the new month's name.
  const data = budget.currentData;
  const hasFailed = Boolean(budget.error) && !data;
  const isLoading = !data && !hasFailed;
  const hasAnswer = Boolean(data) || hasFailed;
  let toSay: string | undefined;
  if (monthToAnnounce === month && hasAnswer) {
    setMonthToAnnounce(null);
    toSay = budgetMonthAnnouncement(month, data);
  }
  if (hasFailed && failedMonth !== month) {
    setFailedMonth(month);
  } else if (data && failedMonth === month) {
    setFailedMonth(null);
    toSay ??= budgetMonthAnnouncement(month, data);
  }
  if (toSay) setAnnouncement({ words: toSay, count: announcement.count + 1 });
  useAnnouncement(announcement.words, "assertive", { repeatKey: announcement.count });
  const editing = data?.lines.find((line) => line.spending_category_id === editingId);

  function changeMonth(next: string): void {
    setMonthToAnnounce(next);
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
