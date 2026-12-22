import { useTheme } from "@platform/mobile";
import { ActivityIndicator, Text, View } from "react-native";
import { MAP_MESSAGES } from "../../../constants/wowMap";

/** "Searching…" while the matches for what's typed are worked out behind the typing. */
export default function MapSearchBusy() {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View accessibilityLabel={MAP_MESSAGES.searching} accessibilityLiveRegion="polite" accessible style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs }}>
      <ActivityIndicator color={colors.mutedForeground} size="small" />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MAP_MESSAGES.searching}</Text>
    </View>
  );
}
