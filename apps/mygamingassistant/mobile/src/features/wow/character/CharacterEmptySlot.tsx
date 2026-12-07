import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_ITEM_ICON_SIZE, CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";

/** A socket with nothing in it: dashed, and saying why. */
export default function CharacterEmptySlot({ label, reason }: { label: string; reason: string }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const dashed = { borderWidth: 1, borderStyle: "dashed" as const, borderColor: colors.inputBorder };
  return (
    <View
      accessibilityLabel={`${label}: ${reason}`}
      accessible
      style={{ ...dashed, minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md }}
      testID={CHARACTER_TEST_IDS.slot}
    >
      <View style={{ ...dashed, width: CHARACTER_ITEM_ICON_SIZE, height: CHARACTER_ITEM_ICON_SIZE, borderRadius: radius.sm }} />
      <Text style={{ flex: 1, fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {label}: {reason}
      </Text>
    </View>
  );
}
