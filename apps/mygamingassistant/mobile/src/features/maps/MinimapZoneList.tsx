import type { MapZone, ZoneDensity } from "@mygamingassistant/api-client/types/game";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { MINIMAP_MESSAGES, MINIMAP_TEST_IDS } from "../../constants/minimap";

interface MinimapZoneListProps {
  zones: readonly MapZone[];
  density: ZoneDensity | undefined;
  activeZoneSlug: string | null;
  onToggleZone: (zone: MapZone) => void;
}

/** The map's areas as a list, for when its picture didn't load: each shows how many lineups it has, and narrows the board when tapped. */
export default function MinimapZoneList({ zones, density, activeZoneSlug, onToggleZone }: MinimapZoneListProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View accessibilityLabel={MINIMAP_MESSAGES.zonesHeading} style={{ gap: spacing.xs }} testID={MINIMAP_TEST_IDS.zoneList}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {MINIMAP_MESSAGES.zonesHeading}
      </Text>
      {zones.map((zone) => {
        const count = density?.[zone.id]?.count ?? 0;
        const isActive = zone.slug === activeZoneSlug;
        return (
          <Pressable
            key={zone.id}
            accessibilityLabel={`${zone.name}${count > 0 ? `, ${count}` : ""}`}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isActive }}
            onPress={() => onToggleZone(zone)}
            style={{
              minHeight: MIN_TOUCH_TARGET,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing.sm,
              paddingHorizontal: spacing.md,
              borderRadius: radius.md,
              backgroundColor: isActive ? colors.muted : undefined,
            }}
          >
            <Text style={{ flex: 1, fontSize: fontSize.md, fontWeight: isActive ? "600" : "400", color: colors.foreground }}>{zone.name}</Text>
            {count > 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{count}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
