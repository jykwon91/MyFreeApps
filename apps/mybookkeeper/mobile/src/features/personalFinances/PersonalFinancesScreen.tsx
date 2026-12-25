import { useGetPersonalFinancesQuery } from "@mybookkeeper/api-client/store/personalFinancesApi";
import { PERSONAL_FINANCES_ALL_TIME_QUERY } from "@mybookkeeper/api-client/utils/personalFinancesYears";
import type { PersonalFinancesQuery } from "@mybookkeeper/api-client/types/personal-finances/personal-finances-query";
import { EmptyState, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { useState } from "react";
import { ScrollView } from "react-native";
import { MONEY_VIEWS_MESSAGES } from "../../constants/moneyViews";
import { PERSONAL_FINANCES_SCREEN_MESSAGES as MESSAGES } from "../../constants/personalFinances";
import PersonalFinancesBody from "./PersonalFinancesBody";
import PersonalFinancesControls from "./PersonalFinancesControls";
import PersonalFinancesSkeleton from "./PersonalFinancesSkeleton";

/** Money in and out through the accounts over a year or all time: the range first, then totals, the chart and where it came from and went. */
export default function PersonalFinancesScreen() {
  const { spacing } = useTheme();
  const [query, setQuery] = useState<PersonalFinancesQuery>(PERSONAL_FINANCES_ALL_TIME_QUERY);
  const finances = useGetPersonalFinancesQuery(query);
  const { refresh, refreshControl } = useRefresh(async () => {
    await finances.refetch();
  }, finances.error);

  // currentData, never data: data keeps the last range's answer, which would sit under the new range's name.
  const data = finances.currentData;
  const hasFailed = Boolean(finances.error) && !data;
  const isLoading = !data && !hasFailed;
  // The year list is the one thing kept from an earlier answer, so the picker stays while a new range loads.
  const years = finances.data?.years ?? [];

  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      testID="personal-finances-screen"
    >
      <StaleDataBanner isShown={Boolean(finances.error && data)} />
      <PersonalFinancesControls onChange={setQuery} value={query} years={years} />
      {isLoading ? <PersonalFinancesSkeleton /> : null}
      {hasFailed ? (
        <EmptyState
          action={{ label: MONEY_VIEWS_MESSAGES.tryAgain, loadingText: MONEY_VIEWS_MESSAGES.retrying, isLoading: finances.isFetching, onPress: refresh }}
          body={MESSAGES.loadFailedBody}
          heading={MESSAGES.loadFailedHeading}
        />
      ) : null}
      {data ? <PersonalFinancesBody finances={data} isAllTime={query.start === null && query.end === null} /> : null}
    </ScrollView>
  );
}
