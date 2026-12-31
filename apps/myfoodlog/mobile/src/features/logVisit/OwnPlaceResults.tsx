import { useListPlacesInfiniteQuery } from "@myfoodlog/api-client/store/placesApi";
import type { Place } from "@myfoodlog/api-client/types/place/place";
import type { PlaceCreateRequest } from "@myfoodlog/api-client/types/place/place-create-request";
import { useTheme } from "@platform/mobile";
import { useEffect, useMemo } from "react";
import { Text, View } from "react-native";
import { PLACE_STEP_COPY } from "../../constants/logVisit";
import { candidateDetail } from "../../utils/candidateDetail";
import { matchingPlaces } from "../../utils/matchingPlaces";
import { ownPlaceChoices } from "../../utils/ownPlaceChoices";
import { pendingPlaceRequests } from "../../utils/pendingPlaceRequests";
import { useOutbox } from "../outbox/useOutbox";
import OwnPlaceSearchProgress from "./OwnPlaceSearchProgress";
import PlaceResultRow from "./PlaceResultRow";

interface OwnPlaceResultsProps {
  /** What was typed: the places whose name contains it, or the newest few for nothing. */
  query: string;
  onPick: (place: Place) => void;
  /** A place saved on the phone and not sent yet. */
  onPickPending: (request: PlaceCreateRequest) => void;
}

/**
 * The owner's own places, to go back to: the ones waiting on the phone first, then the saved ones, which load page by page
 * as long as something is typed, so every one is searched, and it all works with a weak signal. While the rest load it says
 * so, and when a page fails it says that and offers to try again, rather than quietly searching fewer places.
 */
export default function OwnPlaceResults({ query, onPick, onPickPending }: OwnPlaceResultsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { rows } = useOutbox();
  const places = useListPlacesInfiniteQuery({});
  const isSearching = query.trim() !== "";
  const { data, hasNextPage, isFetching, isFetchingNextPage, isError, fetchNextPage, refetch } = places;
  useEffect(() => {
    if (isSearching && hasNextPage && !isFetchingNextPage && !isError) void fetchNextPage();
  }, [isSearching, hasNextPage, isFetchingNextPage, isError, fetchNextPage]);
  const choices = useMemo(() => ownPlaceChoices(pendingPlaceRequests(rows), data?.pages.flatMap((page) => page.items) ?? []), [rows, data]);
  const shown = matchingPlaces(choices, query);
  const isLoadingMore = isSearching && !isError && (isFetchingNextPage || hasNextPage);
  const isLoadingFirst = isSearching && data === undefined && isFetching && !isError;
  // Reloads the pages already loaded, whichever one failed (a failed reload has no next page to ask for).
  const retry = () => void refetch();
  return (
    <View style={{ gap: spacing.xs }}>
      {shown.length === 0 ? null : (
        <>
          <Text accessibilityRole="header" style={{ color: colors.mutedForeground, fontSize: fontSize.sm, fontWeight: "600" }}>
            {PLACE_STEP_COPY.yourPlaces}
          </Text>
          {shown.map((choice) => (
            <PlaceResultRow
              detail={candidateDetail(choice.address, choice.cuisine)}
              key={choice.key}
              name={choice.name}
              onPress={() => (choice.source.kind === "pending" ? onPickPending(choice.source.request) : onPick(choice.source.place))}
            />
          ))}
        </>
      )}
      <OwnPlaceSearchProgress isFailed={isSearching && isError} isLoading={isLoadingMore || isLoadingFirst} onRetry={retry} />
    </View>
  );
}
