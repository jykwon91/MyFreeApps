import { useAnnouncement, useTheme } from "@platform/mobile";
import { ActivityIndicator, Text, View } from "react-native";
import { MAP_ANNOUNCE_DELAY_MS, MAP_MESSAGES } from "../../../constants/wowMap";

/**
 * "Searching…" while the matches for what's typed are worked out behind the typing. A screen reader hears it only when
 * the search lags the typing for a while (a short lag is never said; the match count follows once it catches up).
 */
export default function MapSearchBusy() {
  const { colors, spacing, fontSize } = useTheme();
  useAnnouncement(MAP_MESSAGES.searching, "polite", { delayMs: MAP_ANNOUNCE_DELAY_MS });
  return (
    <View accessibilityLabel={MAP_MESSAGES.searching} accessible style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs }}>
      <ActivityIndicator color={colors.mutedForeground} size="small" />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MAP_MESSAGES.searching}</Text>
    </View>
  );
}
