import { useListPlacesInfiniteQuery } from "@myfoodlog/api-client/store/placesApi";
import type { Place } from "@myfoodlog/api-client/types/place/place";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { PLACE_STEP_COPY } from "../../constants/logVisit";
import { candidateDetail } from "../../utils/candidateDetail";
import { matchingPlaces } from "../../utils/matchingPlaces";
import PlaceResultRow from "./PlaceResultRow";

interface OwnPlaceResultsProps {
  /** What was typed: the places whose name contains it, or the newest few for nothing. */
  query: string;
  onPick: (place: Place) => void;
}

/** The owner's own places, to go back to: from the ones already loaded, so it works with a weak signal and costs no lookup. */
export default function OwnPlaceResults({ query, onPick }: OwnPlaceResultsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const places = useListPlacesInfiniteQuery({});
  const loaded = useMemo(() => places.data?.pages.flatMap((page) => page.items) ?? [], [places.data]);
  const shown = matchingPlaces(loaded, query);
  if (shown.length === 0) return null;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text accessibilityRole="header" style={{ color: colors.mutedForeground, fontSize: fontSize.sm, fontWeight: "600" }}>
        {PLACE_STEP_COPY.yourPlaces}
      </Text>
      {shown.map((place) => (
        <PlaceResultRow detail={candidateDetail(place.address, place.cuisine)} key={place.id} name={place.name} onPress={() => onPick(place)} />
      ))}
    </View>
  );
}
