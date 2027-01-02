import { SEARCH_QUERY_MAX_LENGTH } from "@myfoodlog/api-client/constants/limits";
import { characterCount } from "@platform/core/utils/characterCount";
import { ChipButton, KeyboardAwareScroll, SearchField, SegmentedControl, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import { PLACES_COPY } from "../../constants/places";
import { SEARCH_DEBOUNCE_MS, SEARCH_MIN_LENGTH } from "../../constants/search";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { MAP_COPY } from "../../constants/map";
import type { PlacesFilter } from "../../types/PlacesFilter";
import type { PlacesView } from "../../types/PlacesView";
import { isMapAvailable } from "../../utils/isMapAvailable";
import PlaceListing from "./PlaceListing";
import PlacesMap from "./PlacesMap";
import PlaceSearchResults from "./PlaceSearchResults";

const VIEWS = [
  { value: "list", label: MAP_COPY.viewList },
  { value: "map", label: MAP_COPY.viewMap },
] as const;

const FILTERS = [
  { value: "all", label: PLACES_COPY.filterAll },
  { value: "go_back", label: PLACES_COPY.filterGoBack },
  { value: "skip", label: PLACES_COPY.filterSkip },
] as const;

/**
 * The second tab: the owner's places (all, or the go-back and skip lists), and a search over their dishes, notes and
 * place names that asks the server as they type, once they pause. On an iPhone the places can also be seen on a map.
 */
export default function PlacesScreen() {
  const { spacing } = useTheme();
  const [filter, setFilter] = useState<PlacesFilter>("all");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<PlacesView>("list");
  const [isLovedOnly, setIsLovedOnly] = useState(false);
  const settled = useDebouncedValue(query.trim(), SEARCH_DEBOUNCE_MS);
  const isSearching = settled.length >= SEARCH_MIN_LENGTH;

  return (
    <KeyboardAwareScroll contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} keyboardShouldPersistTaps="handled">
      <SearchField
        accessibilityLabel={PLACES_COPY.searchLabel}
        counter={characterCount(query, SEARCH_QUERY_MAX_LENGTH)}
        maxLength={SEARCH_QUERY_MAX_LENGTH}
        onChangeText={setQuery}
        onClear={() => setQuery("")}
        placeholder={PLACES_COPY.searchPlaceholder}
        value={query}
      />
      {isSearching ? (
        <>
          <View style={{ flexDirection: "row" }}>
            <ChipButton isChecked={isLovedOnly} label={PLACES_COPY.lovedOnly} onPress={() => setIsLovedOnly((current) => !current)} />
          </View>
          <PlaceSearchResults query={settled} reaction={isLovedOnly ? "loved" : undefined} />
        </>
      ) : (
        <>
          <SegmentedControl accessibilityLabel={PLACES_COPY.filtersLabel} onChange={setFilter} segments={FILTERS} value={filter} />
          {isMapAvailable() ? <SegmentedControl accessibilityLabel={MAP_COPY.viewLabel} onChange={setView} segments={VIEWS} value={view} /> : null}
          {isMapAvailable() && view === "map" ? <PlacesMap filter={filter} /> : <PlaceListing filter={filter} />}
        </>
      )}
    </KeyboardAwareScroll>
  );
}

