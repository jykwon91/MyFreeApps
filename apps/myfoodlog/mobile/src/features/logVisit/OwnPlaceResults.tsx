import { useListPlacesInfiniteQuery } from "@myfoodlog/api-client/store/placesApi";
import type { Place } from "@myfoodlog/api-client/types/place/place";
import type { PlaceCreateRequest } from "@myfoodlog/api-client/types/place/place-create-request";
import { useTheme } from "@platform/mobile";
import { useEffect, useMemo } from "react";
import { Text, View } from "react-native";
import { PLACE_STEP_COPY } from "../../constants/logVisit";
import { candidateDetail } from "../../utils/candidateDetail";
import { matchingPlaces } from "../../utils/matchingPlaces";
import { pendingPlaceRequests } from "../../utils/pendingPlaceRequests";
import { useOutbox } from "../outbox/useOutbox";
import PlaceResultRow from "./PlaceResultRow";

interface OwnPlaceResultsProps {
  /** What was typed: the places whose name contains it, or the newest few for nothing. */
  query: string;
  onPick: (place: Place) => void;
  /** A place saved on the phone and not sent yet. */
  onPickPending: (request: PlaceCreateRequest) => void;
}

interface OwnPlaceChoice {
  key: string;
  name: string;
  address: string | null;
  cuisine: string | null;
  pick: () => void;
}

/**
 * The owner's own places, to go back to: the ones waiting on the phone first, then the saved ones, which load page by page
 * as long as something is typed, so every one is searched, and it all works with a weak signal.
 */
export default function OwnPlaceResults({ query, onPick, onPickPending }: OwnPlaceResultsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { rows } = useOutbox();
  const places = useListPlacesInfiniteQuery({});
  const isSearching = query.trim() !== "";
  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = places;
  useEffect(() => {
    if (isSearching && hasNextPage && !isFetchingNextPage && !isError) void fetchNextPage();
  }, [isSearching, hasNextPage, isFetchingNextPage, isError, fetchNextPage]);
  const choices = useMemo<OwnPlaceChoice[]>(() => {
    const pending = pendingPlaceRequests(rows).map((request) => ({ key: request.client_id, name: request.name, address: request.address, cuisine: request.cuisine, pick: () => onPickPending(request) }));
    const saved = (places.data?.pages.flatMap((page) => page.items) ?? []).map((place) => ({ key: place.id, name: place.name, address: place.address, cuisine: place.cuisine, pick: () => onPick(place) }));
    return [...pending, ...saved];
  }, [rows, places.data, onPick, onPickPending]);
  const shown = matchingPlaces(choices, query);
  if (shown.length === 0) return null;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text accessibilityRole="header" style={{ color: colors.mutedForeground, fontSize: fontSize.sm, fontWeight: "600" }}>
        {PLACE_STEP_COPY.yourPlaces}
      </Text>
      {shown.map((choice) => (
        <PlaceResultRow detail={candidateDetail(choice.address, choice.cuisine)} key={choice.key} name={choice.name} onPress={choice.pick} />
      ))}
    </View>
  );
}
