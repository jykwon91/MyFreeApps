import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import { IN_APP_LINK_GLYPH } from "../../../constants/gameBoard";

interface SheetRowProps {
  label: string;
  onPress: () => void;
}

/** A ruled row that opens a sheet of explanation. */
export default function SheetRow({ label, onPress }: SheetRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        borderTopWidth: 1,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.muted : undefined,
      })}
    >
      <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>{label}</Text>
      <Text importantForAccessibility="no" style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
        {IN_APP_LINK_GLYPH}
      </Text>
    </Pressable>
  );
}
