import { SAVINGS_POLL_MS } from "@mybookkeeper/api-client/constants/savings";
import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import { savingsApi, useGetSavingsOverviewQuery } from "@mybookkeeper/api-client/store/savingsApi";
import { EmptyState, StaleDataBanner, useRefresh, useScreenFocused, useTheme } from "@platform/mobile";
import { ScrollView, Text } from "react-native";
import { SAVINGS_SCREEN_MESSAGES as MESSAGES } from "../../constants/savings";
import { useWriteAccess } from "../workspace/useWriteAccess";
import SavingsBody from "./SavingsBody";
import SavingsSkeleton from "./SavingsSkeleton";
import { useResearchFinishedAnnouncement } from "./useResearchFinishedAnnouncement";

/**
 * Researched ways to save. While a run is going the screen re-reads every few seconds, only while it is showing.
 * It is the one query, so the polling stops by itself once the run finishes.
 */
export default function SavingsScreen() {
  const { colors, spacing, fontSize } = useTheme();
  const writeAccess = useWriteAccess();
  const canWrite = writeAccess === "allowed";
  const isFocused = useScreenFocused();
  // The rate has to be known before subscribing, so it comes from what is already cached.
  const cached = savingsApi.endpoints.getSavingsOverview.useQueryState(undefined);
  const pollingInterval = isFocused && cached.data?.run_in_progress === true ? SAVINGS_POLL_MS : 0;
  const query = useGetSavingsOverviewQuery(undefined, { pollingInterval, skipPollingIfUnfocused: true });
  const { refresh, refreshControl } = useRefresh(async () => {
    await query.refetch();
  }, query.error);
  const data = query.currentData;
  const hasFailed = Boolean(query.error) && !data;
  const isLoading = !data && !hasFailed;
  useResearchFinishedAnnouncement(data);

  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      testID="savings-screen"
    >
      <StaleDataBanner isShown={Boolean(query.error && data)} />
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.pageSubtitle}</Text>
      {isLoading ? <SavingsSkeleton showsControls={writeAccess !== "denied"} /> : null}
      {hasFailed ? (
        <EmptyState
          action={{ label: MESSAGES.tryAgain, loadingText: MESSAGES.retrying, isLoading: query.isFetching, onPress: refresh }}
          body={MESSAGES.loadFailedBody}
          heading={MESSAGES.loadFailedHeading}
        />
      ) : null}
      {data ? <SavingsBody canWrite={canWrite} overview={data} /> : null}
    </ScrollView>
  );
}
