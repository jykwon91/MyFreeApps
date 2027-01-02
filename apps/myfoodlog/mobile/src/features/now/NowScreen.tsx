import { useGetRecentVisitsQuery } from "@myfoodlog/api-client/store/visitsApi";
import { EmptyState, LoadingButton, SectionError, useRefresh, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { RefreshControl, ScrollView, View } from "react-native";
import SectionHeading from "../../components/SectionHeading";
import { LOG_VISIT_COPY } from "../../constants/logVisit";
import { NOW_COPY } from "../../constants/now";
import { TEST_IDS } from "../../constants/testIds";
import { waitingItems } from "../../utils/waitingItems";
import SyncBanner from "../outbox/SyncBanner";
import { useOutbox } from "../outbox/useOutbox";
import VisitCard from "../places/VisitCard";
import RecentVisitsSkeleton from "./RecentVisitsSkeleton";
import WaitingRow from "./WaitingRow";

/**
 * The first tab: Log a visit, what is still on the phone waiting to sync, and the latest visits. Logging needs no signal:
 * the visit is saved on the phone and syncs from there.
 */
export default function NowScreen() {
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const { rows, sendingId } = useOutbox();
  const recent = useGetRecentVisitsQuery();
  const { isRefreshing, refresh } = useRefresh(recent.refetch, recent.error);
  const waiting = waitingItems(rows, sendingId);
  const visits = recent.data?.items ?? [];
  const isRecentShown = recent.isLoading || recent.isError || visits.length > 0;
  const hasNothing = waiting.length === 0 && !isRecentShown;

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
      refreshControl={<RefreshControl onRefresh={() => void refresh()} refreshing={isRefreshing} />}
      style={{ backgroundColor: colors.background }}
    >
      <LoadingButton onPress={() => router.push("/log-visit")} testID={TEST_IDS.logVisit}>
        {LOG_VISIT_COPY.openButton}
      </LoadingButton>
      <SyncBanner />
      {waiting.length === 0 ? null : (
        <View style={{ gap: spacing.md }}>
          <SectionHeading>{NOW_COPY.waitingHeading}</SectionHeading>
          {waiting.map((item) => (
            <WaitingRow item={item} key={item.key} />
          ))}
        </View>
      )}
      {hasNothing ? <EmptyState body={NOW_COPY.body} heading={NOW_COPY.heading} /> : null}
      {isRecentShown ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeading>{NOW_COPY.recentHeading}</SectionHeading>
          {recent.isLoading ? <RecentVisitsSkeleton /> : null}
          {recent.isError && !recent.isFetching ? <SectionError message={NOW_COPY.recentFailed} onRetry={() => recent.refetch()} retryLabel={NOW_COPY.retry} retryingLabel={NOW_COPY.retrying} /> : null}
          {visits.map((visit) => (
            <VisitCard canFinish key={visit.id} onRefresh={() => void recent.refetch()} showPlace visit={visit} />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}
