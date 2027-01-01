import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import { searchMap, type MapSearchResults, type SearchContext } from "@mygamingassistant/api-client/wow/worldMap/search";
import { useDeferredValue, useMemo } from "react";

interface MapSearchResultsState {
  /** The matches for what was last searched; null while nothing is typed or searched for. */
  results: MapSearchResults | null;
  /** What's typed has moved on: `results` are for an earlier text until the search catches up. */
  isBehind: boolean;
  /** What `results` are for. */
  searched: string;
}

/**
 * The matches for what's typed, searched behind the typing (a keystroke never waits for it). Nothing is searched while
 * `isActive` is false or the text is empty.
 */
export function useMapSearchResults(query: string, isActive: boolean, data: WorldMapData, places: readonly Place[], context: SearchContext): MapSearchResultsState {
  const searched = useDeferredValue(query);
  const results = useMemo(() => (isActive && searched.trim() ? searchMap(searched, data, places, context) : null), [isActive, searched, data, places, context]);
  return { results, isBehind: searched !== query, searched };
}
