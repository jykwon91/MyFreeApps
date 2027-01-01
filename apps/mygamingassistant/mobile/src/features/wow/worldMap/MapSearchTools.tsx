import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import type { MapSearchState } from "@mygamingassistant/api-client/wow/hooks/useMapSearch";
import type { MapSearchView } from "@mygamingassistant/api-client/wow/worldMap/mapSearch";
import { LoadingButton, SwitchRow, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

interface MapSearchToolsProps {
  mapSearch: MapSearchState;
  view: MapSearchView;
  /** Fit the map to every match, on the Map tab. */
  onFitAll: () => void;
}

/** Over a search's "Show all" results: how many, the other faction's too, fit the map to them, or clear them. */
export default function MapSearchTools({ mapSearch, view, onFitAll }: MapSearchToolsProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{WORLD_MAP_COPY.matchCount(view.results.length)}</Text>
      {view.otherFactionCount > 0 || mapSearch.includeOtherFaction ? (
        <SwitchRow
          label={`${WORLD_MAP_COPY.includeOtherFaction}${WORLD_MAP_COPY.otherFactionMore(mapSearch.includeOtherFaction ? 0 : view.otherFactionCount)}`}
          onValueChange={mapSearch.setIncludeOtherFaction}
          value={mapSearch.includeOtherFaction}
        />
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <LoadingButton onPress={onFitAll} variant="secondary">
            {WORLD_MAP_COPY.fitAll}
          </LoadingButton>
        </View>
        <View style={{ flex: 1 }}>
          <LoadingButton onPress={mapSearch.clear} variant="secondary">
            {WORLD_MAP_COPY.clearSearch}
          </LoadingButton>
        </View>
      </View>
    </View>
  );
}
