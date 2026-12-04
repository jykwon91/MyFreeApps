import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { MORE_ROW_ICON_LINES, MORE_ROW_ICON_TILE } from "../constants/moreRow";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import type { MoreRowProps } from "../types/MoreRowProps";
import ClampedText from "./ClampedText";

/** One place on the More menu: it opens the app's own screen. */
export default function MoreRow({ item, secondary, onPress, icon, linePlaceholder }: MoreRowProps) {
  const { colors, fontSize, spacing, radius } = useTheme();
  const line = linePlaceholder ? undefined : (secondary ?? item.description);
  const lineStyle = { color: colors.mutedForeground, fontSize: fontSize.sm };

  function renderLine() {
    if (linePlaceholder) return linePlaceholder;
    if (!line) return null;
    if (!icon) return <Text style={lineStyle}>{line}</Text>;
    return (
      <ClampedText numberOfLines={MORE_ROW_ICON_LINES} style={lineStyle}>
        {line}
      </ClampedText>
    );
  }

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
      {icon ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: MORE_ROW_ICON_TILE,
            height: MORE_ROW_ICON_TILE,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: radius.md,
            backgroundColor: colors.muted,
          }}
        >
          {icon}
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foreground, fontSize: fontSize.md }}>{item.label}</Text>
        {renderLine()}
      </View>
    </Pressable>
  );
}
