import { router } from "expo-router";
import { useRef } from "react";
import { Pressable, Text, View } from "react-native";
import { EXTERNAL_LINK_GLYPH, LINK_MESSAGES } from "../constants/links";
import { useOpenWebsite } from "../hooks/useOpenWebsite";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import type { MoreRowProps } from "../types/MoreRowProps";

/** One place on the More menu: the app's own screen when it has one, otherwise the website. */
export default function MoreRow({ item, webBaseUrl, secondary, onPress }: MoreRowProps) {
  const { colors, fontSize, spacing } = useTheme();
  const openWebsite = useOpenWebsite();
  const isOpening = useRef(false);
  const line = secondary ?? item.description;
  const opensWebsite = !item.screen && !onPress;

  async function open(webPath: NonNullable<typeof item.webPath>) {
    if (isOpening.current) return;
    isOpening.current = true;
    try {
      await openWebsite(webBaseUrl, webPath);
    } finally {
      isOpening.current = false;
    }
  }

  return (
    <Pressable
      accessibilityHint={item.screen ? undefined : LINK_MESSAGES.opensBrowser}
      accessibilityLabel={line ? `${item.label}, ${line}` : item.label}
      accessibilityRole={item.screen ? "button" : "link"}
      onPress={() => {
        if (onPress) onPress();
        else if (item.screen) router.push(item.screen);
        else if (item.webPath) void open(item.webPath);
      }}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingVertical: spacing.xs,
        backgroundColor: pressed ? colors.muted : colors.background,
      })}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foreground, fontSize: fontSize.md }}>{item.label}</Text>
        {line ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{line}</Text> : null}
      </View>
      {opensWebsite ? (
        <Text importantForAccessibility="no" style={{ color: colors.mutedForeground, fontSize: fontSize.md }}>
          {EXTERNAL_LINK_GLYPH}
        </Text>
      ) : null}
    </Pressable>
  );
}
