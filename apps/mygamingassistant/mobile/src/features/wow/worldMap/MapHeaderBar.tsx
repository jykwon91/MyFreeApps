import type { MapView } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import Layers from "lucide-react-native/icons/layers";
import List from "lucide-react-native/icons/list";
import { Text, View } from "react-native";
import { MAP_MESSAGES } from "../../../constants/wowMap";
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

/** Over the map: up a level, its name, the zones on it (so opening one never needs a precise tap) and the layers. */
export default function MapHeaderBar({ map, parent, hasZones, onUp, onZones, onLayers }: MapHeaderBarProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs }}>
      {parent ? <MapIconButton icon={ChevronUp} label={MAP_MESSAGES.up(parent.name)} onPress={onUp} /> : null}
      <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {MAP_MESSAGES.mapTitle(map.name)}
      </Text>
      {hasZones ? <MapIconButton icon={List} label={MAP_MESSAGES.zones} onPress={onZones} /> : null}
      <MapIconButton icon={Layers} label={MAP_MESSAGES.layers} onPress={onLayers} />
    </View>
  );
}
