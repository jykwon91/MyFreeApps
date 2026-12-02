import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import type { MoreRowProps } from "../types/MoreRowProps";

/** One place on the More menu: it opens the app's own screen. */
export default function MoreRow({ item, secondary, onPress }: MoreRowProps) {
  const { colors, fontSize, spacing } = useTheme();
  const line = secondary ?? item.description;

  return (
    <Pressable
      accessibilityLabel={line ? `${item.label}, ${line}` : item.label}
      accessibilityRole="button"
      onPress={() => {
        if (onPress) onPress();
        else router.push(item.screen);
      }}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingVertical: spacing.xs,
        backgroundColor: pressed ? colors.muted : undefined,
      })}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foreground, fontSize: fontSize.md }}>{item.label}</Text>
        {line ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{line}</Text> : null}
      </View>
    </Pressable>
  );
}
