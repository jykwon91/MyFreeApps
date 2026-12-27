import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, ScrollView, Text, View } from "react-native";
import { MINIMAP_COLORS, MINIMAP_MESSAGES, MINIMAP_TEST_IDS } from "../../constants/minimap";
import type { MinimapPin } from "../../types/MinimapPin";
import { clusterLineups } from "../../utils/minimapPins";

interface MinimapClusterListProps {
  pins: readonly MinimapPin[];
  onOpenLineup: (lineupId: string) => void;
  onClose: () => void;
}

const MAX_LIST_HEIGHT = MIN_TOUCH_TARGET * 4;

/** The lineups under a numbered badge, so one can be told from the others and opened. */
export default function MinimapClusterList({ pins, onOpenLineup, onClose }: MinimapClusterListProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const lineups = clusterLineups(pins);
  return (
    <View
      style={{
        position: "absolute",
        left: spacing.sm,
        right: spacing.sm,
        bottom: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        overflow: "hidden",
      }}
      testID={MINIMAP_TEST_IDS.clusterList}
    >
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.sm, color: colors.mutedForeground }}>
          {MINIMAP_MESSAGES.clusterTitle(lineups.length)}
        </Text>
        <Pressable
          accessibilityLabel={MINIMAP_MESSAGES.clusterClose}
          accessibilityRole="button"
          hitSlop={spacing.xs}
          onPress={onClose}
          style={{ minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={{ fontSize: fontSize.lg, color: colors.mutedForeground }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView style={{ maxHeight: MAX_LIST_HEIGHT }}>
        {lineups.map((pin) => (
          <Pressable
            key={pin.lineupId}
            accessibilityLabel={`${pin.title}, ${pin.detail}`}
            accessibilityRole="button"
            onPress={() => onOpenLineup(pin.lineupId)}
            style={({ pressed }) => ({
              minHeight: MIN_TOUCH_TARGET,
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
              paddingHorizontal: spacing.md,
              backgroundColor: pressed ? colors.muted : undefined,
            })}
          >
            <View
              importantForAccessibility="no-hide-descendants"
              style={{ width: spacing.sm, height: spacing.sm, borderRadius: radius.full, backgroundColor: MINIMAP_COLORS[pin.kind] }}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{pin.title}</Text>
              <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{pin.detail}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
