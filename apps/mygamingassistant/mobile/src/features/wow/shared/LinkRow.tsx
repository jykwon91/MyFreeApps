import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { IN_APP_LINK_GLYPH } from "../../../constants/gameBoard";

interface LinkRowProps {
  /** What the whole row reads aloud. */
  label: string;
  onPress: () => void;
  /** A picture before the text. */
  leading?: ReactNode;
  /** A line above the row, where it follows something that isn't a list. */
  isRuled?: boolean;
  children: ReactNode;
}

/** A WoW row that opens something: its content, with the mark that says it opens. */
export default function LinkRow({ label, onPress, leading, isRuled = false, children }: LinkRowProps) {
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
        paddingVertical: spacing.sm,
        borderTopWidth: isRuled ? 1 : 0,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.muted : undefined,
      })}
    >
      {leading}
      <View style={{ flex: 1, gap: spacing.xs }}>{children}</View>
      <Text importantForAccessibility="no" style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
        {IN_APP_LINK_GLYPH}
      </Text>
    </Pressable>
  );
}
