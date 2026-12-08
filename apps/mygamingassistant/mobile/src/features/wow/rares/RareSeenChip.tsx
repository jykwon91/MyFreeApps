import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RARES_MESSAGES, RARES_TEST_IDS } from "../../../constants/wowRares";

/** "Seen / killed" in words beside the rank, so a ticked card doesn't rely on dimming or on the checkbox alone. The checkbox says it to a screen reader. */
export default function RareSeenChip() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ paddingHorizontal: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.muted }}
      testID={RARES_TEST_IDS.seenChip}
    >
      <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{RARES_MESSAGES.seen}</Text>
    </View>
  );
}
