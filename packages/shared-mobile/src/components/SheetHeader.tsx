import { Pressable, Text, View } from "react-native";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import type { SheetHeaderProps } from "../types/SheetHeaderProps";

/** A sheet's title with its text buttons (Close, Done, Clear) beside it. */
export default function SheetHeader({ title, actions }: SheetHeaderProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: spacing.lg, paddingRight: spacing.xs, paddingTop: spacing.sm }}>
      <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {title}
      </Text>
      {actions.map((action) => (
        <Pressable
          accessibilityLabel={action.accessibilityLabel}
          accessibilityRole="button"
          key={action.label}
          onPress={action.onPress}
          style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.md }}
        >
          <Text style={{ fontSize: fontSize.md, color: colors.primary }}>{action.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
