import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import type { PlayerFaction, WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { areaLabel, distanceLabel } from "@mygamingassistant/api-client/wow/worldMap/describeRank";
import type { RankedPoi } from "@mygamingassistant/api-client/wow/worldMap/nearest";
import { LoadingButton, useLargeText, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { MAP_MESSAGES, MAP_ROW_ICON_SIZE, MAP_TEST_IDS } from "../../../constants/wowMap";
import { mapPoiGlyph } from "../../../utils/mapPoiGlyph";
import GameIcon from "../shared/GameIcon";
import MapPoiBadges from "./MapPoiBadges";

interface MapPoiRowProps {
  ranked: RankedPoi;
  data: WorldMapData;
  faction: PlayerFaction;
  /** Above the name in the nearest list ("Warlock trainer"). */
  heading?: string;
  selected: boolean;
  onShowOnMap: (poiId: string) => void;
  onDirections: (poiId: string) => void;
  /** What only this kind of place has (its quests, a dungeon's level). */
  children?: ReactNode;
}

/** A place in the list: what and who it is, where and how far, and Show on map and Directions. */
export default function MapPoiRow({ ranked, data, faction, heading, selected, onShowOnMap, onDirections, children }: MapPoiRowProps) {
  const { colors, spacing, fontSize, radius } = useTheme();
  // At large text sizes the two buttons stack, each with the row's full width.
  const isLargeText = useLargeText();
  const { poi, zone } = ranked;
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: selected ? 2 : 1, borderColor: selected ? colors.primary : colors.border, backgroundColor: colors.card }}
      testID={MAP_TEST_IDS.row}
    >
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <GameIcon glyph={mapPoiGlyph(poi)} icon={null} size={MAP_ROW_ICON_SIZE} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          {heading ? <Text style={{ fontSize: fontSize.xs, fontWeight: "600", color: colors.mutedForeground, textTransform: "uppercase" }}>{heading}</Text> : null}
          <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
            {poi.name}
          </Text>
          {poi.title ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{poi.title}</Text> : null}
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{`${areaLabel(poi, zone)} · ${distanceLabel(ranked, data)}`}</Text>
        </View>
      </View>
      {children}
      <MapPoiBadges faction={faction} poi={poi} />
      <View style={{ flexDirection: isLargeText ? "column" : "row", gap: spacing.sm }}>
        <View style={{ flex: isLargeText ? undefined : 1 }}>
          <LoadingButton accessibilityLabel={MAP_MESSAGES.showOnMapLabel(poi.name)} onPress={() => onShowOnMap(poi.id)} variant="secondary">
            {WORLD_MAP_COPY.showOnMap}
          </LoadingButton>
        </View>
        <View style={{ flex: isLargeText ? undefined : 1 }}>
          <LoadingButton accessibilityLabel={DIRECTIONS_COPY.directionsTo(poi.name)} onPress={() => onDirections(poi.id)} variant="secondary">
            {DIRECTIONS_COPY.button}
          </LoadingButton>
        </View>
      </View>
    </View>
  );
}
