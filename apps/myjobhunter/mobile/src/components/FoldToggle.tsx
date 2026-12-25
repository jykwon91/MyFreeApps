import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import { FOLD_GLYPHS } from "../constants/foldGlyphs";
import type { FoldToggleProps } from "../types/FoldToggleProps";

/** A line that opens and folds the section under it: a mark for which way it goes, then the label. */
export default function FoldToggle({ label, hint, isOpen, onToggle, isTitle = false }: FoldToggleProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityHint={hint}
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ expanded: isOpen }}
      onPress={onToggle}
      style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm }}
    >
      <Text importantForAccessibility="no" style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {isOpen ? FOLD_GLYPHS.open : FOLD_GLYPHS.closed}
      </Text>
      <Text style={isTitle ? { flexShrink: 1, fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground } : { fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {label}
      </Text>
    </Pressable>
  );
}
