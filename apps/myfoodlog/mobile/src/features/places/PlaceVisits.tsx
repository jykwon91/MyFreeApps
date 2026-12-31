import { useListVisitsInfiniteQuery } from "@myfoodlog/api-client/store/visitsApi";
import { SectionError, useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { PLACE_DETAIL_COPY } from "../../constants/places";
import RecentVisitsSkeleton from "../now/RecentVisitsSkeleton";
import LoadMoreButton from "./LoadMoreButton";
import VisitCard from "./VisitCard";

/** One place's visits, newest first, a page at a time. */
export default function PlaceVisits({ placeId }: { placeId: string }) {
  const { colors, spacing, fontSize } = useTheme();
  const visits = useListVisitsInfiniteQuery({ placeId });
  const items = useMemo(() => visits.data?.pages.flatMap((page) => page.items) ?? [], [visits.data]);
  if (visits.isLoading) return <RecentVisitsSkeleton />;
  if (visits.isError && items.length === 0) {
    return <SectionError message={PLACE_DETAIL_COPY.visitsFailed} onRetry={() => visits.refetch()} retryLabel={PLACE_DETAIL_COPY.retry} retryingLabel={PLACE_DETAIL_COPY.retrying} />;
  }
  if (items.length === 0) return <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{PLACE_DETAIL_COPY.noVisits}</Text>;
  return (
    <View style={{ gap: spacing.md }}>
      {items.map((visit) => (
        <VisitCard key={visit.id} onRefresh={() => void visits.refetch()} showPlace={false} visit={visit} />
      ))}
      {visits.hasNextPage ? <LoadMoreButton isLoading={visits.isFetchingNextPage} label={PLACE_DETAIL_COPY.loadMore} loadingLabel={PLACE_DETAIL_COPY.loadingMore} onPress={() => void visits.fetchNextPage()} /> : null}
    </View>
  );
}
