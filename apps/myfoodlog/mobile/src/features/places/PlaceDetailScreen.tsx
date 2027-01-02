import { PLACE_PROVIDER } from "@myfoodlog/api-client/constants/placeProviders";
import { useGetPlaceQuery } from "@myfoodlog/api-client/store/placesApi";
import { KeyboardAwareScroll, SectionError, useRefresh, useTheme } from "@platform/mobile";
import { Stack } from "expo-router";
import { RefreshControl, Text, View } from "react-native";
import SectionHeading from "../../components/SectionHeading";
import { PLACE_DETAIL_COPY } from "../../constants/places";
import { candidateDetail } from "../../utils/candidateDetail";
import NeverNudgeRow from "../nudge/NeverNudgeRow";
import PlaceDetailSkeleton from "./PlaceDetailSkeleton";
import PlaceListState from "./PlaceListState";
import PlaceVisits from "./PlaceVisits";

/** A place: where it is, which list it's on, and every visit there (with the dishes and photos), newest first. */
export default function PlaceDetailScreen({ placeId }: { placeId: string }) {
  const { colors, spacing, fontSize } = useTheme();
  const place = useGetPlaceQuery(placeId);
  const { isRefreshing, refresh } = useRefresh(place.refetch, place.error);
  const detail = place.data === undefined ? null : candidateDetail(place.data.address, place.data.cuisine);
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: place.data?.name ?? "", headerBackTitle: PLACE_DETAIL_COPY.backTitle }} />
      <KeyboardAwareScroll
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
        refreshControl={<RefreshControl onRefresh={() => void refresh()} refreshing={isRefreshing} />}
      >
        {place.isLoading ? <PlaceDetailSkeleton /> : null}
        {place.isError && place.data === undefined ? (
          <SectionError message={PLACE_DETAIL_COPY.loadFailed} onRetry={() => place.refetch()} retryLabel={PLACE_DETAIL_COPY.retry} retryingLabel={PLACE_DETAIL_COPY.retrying} />
        ) : null}
        {place.data === undefined ? null : (
          <>
            <View style={{ gap: spacing.xs }}>
              <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.xl, fontWeight: "600" }}>
                {place.data.name}
              </Text>
              {detail === null ? null : <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{detail}</Text>}
              {place.data.provider === PLACE_PROVIDER.OSM ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{PLACE_DETAIL_COPY.attribution}</Text> : null}
            </View>
            <View style={{ gap: spacing.md }}>
              <SectionHeading>{PLACE_DETAIL_COPY.listHeading}</SectionHeading>
              <PlaceListState place={place.data} />
            </View>
            <NeverNudgeRow placeId={placeId} />
            <View style={{ gap: spacing.md }}>
              <SectionHeading>{PLACE_DETAIL_COPY.visitsHeading}</SectionHeading>
              <PlaceVisits placeId={placeId} />
            </View>
          </>
        )}
      </KeyboardAwareScroll>
    </>
  );
}
