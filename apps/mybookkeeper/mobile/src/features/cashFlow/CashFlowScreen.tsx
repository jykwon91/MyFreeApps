import { CASH_FLOW_DEFAULT_RANGE, CASH_FLOW_DEFAULT_SCOPE } from "@mybookkeeper/api-client/constants/budget";
import { useGetCashFlowQuery } from "@mybookkeeper/api-client/store/budgetApi";
import type { CashFlowQuery } from "@mybookkeeper/api-client/types/cash-flow/cash-flow-query";
import { EmptyState, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { useState } from "react";
import { ScrollView } from "react-native";
import { CASH_FLOW_SCREEN_MESSAGES as MESSAGES } from "../../constants/cashFlow";
import { MONEY_VIEWS_MESSAGES } from "../../constants/moneyViews";
import CashFlowBody from "./CashFlowBody";
import CashFlowControls from "./CashFlowControls";
import CashFlowSkeleton from "./CashFlowSkeleton";

const FIRST_QUERY: CashFlowQuery = { range: CASH_FLOW_DEFAULT_RANGE, scope: CASH_FLOW_DEFAULT_SCOPE, accountId: null };

/** Money in against money out, month by month: the range, which money and which account first, then totals, the chart and every month. */
export default function CashFlowScreen() {
  const { spacing } = useTheme();
  const [query, setQuery] = useState<CashFlowQuery>(FIRST_QUERY);
  const cashFlow = useGetCashFlowQuery(query);
  const { refresh, refreshControl } = useRefresh(async () => {
    await cashFlow.refetch();
  }, cashFlow.error);

  // currentData, never data: data keeps the last choice's answer, which would sit under the new choice's name.
  const data = cashFlow.currentData;
  const hasFailed = Boolean(cashFlow.error) && !data;
  const isLoading = !data && !hasFailed;

  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      testID="cash-flow-screen"
    >
      <StaleDataBanner isShown={Boolean(cashFlow.error && data)} />
      <CashFlowControls onChange={(change) => setQuery((current) => ({ ...current, ...change }))} value={query} />
      {isLoading ? <CashFlowSkeleton /> : null}
      {hasFailed ? (
        <EmptyState
          action={{ label: MONEY_VIEWS_MESSAGES.tryAgain, loadingText: MONEY_VIEWS_MESSAGES.retrying, isLoading: cashFlow.isFetching, onPress: refresh }}
          body={MESSAGES.loadFailedBody}
          heading={MESSAGES.loadFailedHeading}
        />
      ) : null}
      {data ? <CashFlowBody cashFlow={data} /> : null}
    </ScrollView>
  );
}
