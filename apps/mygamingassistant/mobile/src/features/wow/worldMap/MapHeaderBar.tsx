import type { MapView } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useLargeText, useTheme } from "@platform/mobile";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import Layers from "lucide-react-native/icons/layers";
import List from "lucide-react-native/icons/list";
import { Text, View } from "react-native";
import { MAP_MESSAGES, MAP_TEST_IDS } from "../../../constants/wowMap";
import MapIconButton from "./MapIconButton";

interface MapHeaderBarProps {
  map: MapView;
  /** The map one level up; null on the world map. */
  parent: MapView | null;
  hasZones: boolean;
  onUp: () => void;
  onZones: () => void;
  onLayers: () => void;
}

/**
 * Over the map: up a level, its name, the zones on it (so opening one never needs a precise tap) and the layers. At
 * large text sizes the name takes its own row, so a long word isn't broken to fit beside the buttons.
 */
export default function MapHeaderBar({ map, parent, hasZones, onUp, onZones, onLayers }: MapHeaderBarProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isLargeText = useLargeText();
  const title = (
    <Text accessibilityRole="header" style={{ flex: isLargeText ? undefined : 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
      {MAP_MESSAGES.mapTitle(map.name)}
    </Text>
  );
  return (
    <View style={{ flexDirection: isLargeText ? "column" : "row", alignItems: isLargeText ? "stretch" : "center", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs }} testID={MAP_TEST_IDS.mapHeaderRow}>
      {isLargeText ? title : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, flex: isLargeText ? undefined : 1 }}>
        {parent ? <MapIconButton icon={ChevronUp} label={MAP_MESSAGES.up(parent.name)} onPress={onUp} /> : null}
        {isLargeText ? <View style={{ flex: 1 }} /> : title}
        {hasZones ? <MapIconButton icon={List} label={MAP_MESSAGES.zones} onPress={onZones} /> : null}
        <MapIconButton icon={Layers} label={MAP_MESSAGES.layers} onPress={onLayers} />
      </View>
    </View>
  );
}
