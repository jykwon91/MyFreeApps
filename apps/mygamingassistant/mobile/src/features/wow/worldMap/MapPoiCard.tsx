import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import type { MapPoi, PlayerFaction, WorldMapData, WorldZone } from "@mygamingassistant/api-client/wow/types/worldMap";
import { areaLabel, distanceLabel } from "@mygamingassistant/api-client/wow/worldMap/describeRank";
import { formatCoord } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import type { RankedPoi } from "@mygamingassistant/api-client/wow/worldMap/nearest";
import { LoadingButton, useLargeText, useTheme } from "@platform/mobile";
import type { ComponentRef, RefObject } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MAP_CARD_ICON_SIZE, MAP_MESSAGES, MAP_TEST_IDS } from "../../../constants/wowMap";
import { mapPoiGlyph } from "../../../utils/mapPoiGlyph";
import GameIcon from "../shared/GameIcon";
import MapPoiBadges from "./MapPoiBadges";

interface MapPoiCardProps {
  poi: MapPoi;
  zone: WorldZone;
  /** How far it is, once you've said where you are. */
  ranked: RankedPoi | null;
  data: WorldMapData;
  faction: PlayerFaction;
  onClear: () => void;
  onBackToList: () => void;
  /** Opens directions to this place. */
  onDirections: () => void;
  /** Where a pick moves the screen reader. */
  focusRef: RefObject<ComponentRef<typeof View> | null>;
  /** How tall the card is drawn, so what sits above it can make room. */
  onHeight: (height: number) => void;
  /** The most of the map it may cover (unknown until the map is laid out); past it, the card scrolls. */
  maxHeight: number | undefined;
}

/**
 * The picked place, over the bottom of the map: who and where, its coordinates large enough to read across to the
 * game (a /way line can't be pasted into it from a phone), and the way back to the list.
 */
export default function MapPoiCard({ poi, zone, ranked, data, faction, onClear, onBackToList, onDirections, focusRef, onHeight, maxHeight }: MapPoiCardProps) {
  const { colors, spacing, fontSize, radius } = useTheme();
  const { bottom } = useSafeAreaInsets();
  // At large text sizes the icon goes above the name, which then has the card's full width (no word broken to fit).
  const isLargeText = useLargeText();
  const x = formatCoord(poi.x);
  const y = formatCoord(poi.y);
  const where = ranked ? `${areaLabel(poi, zone)} · ${distanceLabel(ranked, data)}` : areaLabel(poi, zone);
  return (
    <View
      style={{ position: "absolute", left: spacing.sm, right: spacing.sm, bottom: bottom + spacing.sm, maxHeight, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}
      onLayout={(event) => onHeight(event.nativeEvent.layout.height)}
      testID={MAP_TEST_IDS.card}
    >
      <ScrollView contentContainerStyle={{ gap: spacing.sm, padding: spacing.md }} style={{ flexGrow: 0 }} testID={MAP_TEST_IDS.cardScroll}>
        <View ref={focusRef} accessible accessibilityLabel={`${poi.name}${poi.title ? `, ${poi.title}` : ""}, ${where}`} style={{ flexDirection: isLargeText ? "column" : "row", gap: spacing.sm }} testID={MAP_TEST_IDS.cardHeading}>
          <GameIcon glyph={mapPoiGlyph(poi)} icon={null} size={MAP_CARD_ICON_SIZE} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{poi.name}</Text>
            {poi.title ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{poi.title}</Text> : null}
            <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{where}</Text>
          </View>
        </View>
        <Text accessibilityLabel={MAP_MESSAGES.coordinatesLabel(x, y)} selectable style={{ fontSize: fontSize.xl, fontWeight: "700", color: colors.foreground, fontVariant: ["tabular-nums"] }}>
          {MAP_MESSAGES.coordinates(x, y)}
        </Text>
        <MapPoiBadges faction={faction} poi={poi} />
        <LoadingButton accessibilityLabel={DIRECTIONS_COPY.directionsTo(poi.name)} onPress={onDirections}>
          {DIRECTIONS_COPY.button}
        </LoadingButton>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <LoadingButton accessibilityLabel={MAP_MESSAGES.clearSelection(poi.name)} onPress={onClear} variant="secondary">
              {WORLD_MAP_COPY.clear}
            </LoadingButton>
          </View>
          <View style={{ flex: 1 }}>
            <LoadingButton onPress={onBackToList} variant="secondary">
              {MAP_MESSAGES.backToList}
            </LoadingButton>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
