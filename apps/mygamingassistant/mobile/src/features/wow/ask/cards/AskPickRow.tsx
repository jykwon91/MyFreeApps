import { MIN_TOUCH_TARGET, useLargeText, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { PRESSED_OPACITY } from "../../../../constants/wowFade";
import { ASK_LAYOUT, ASK_MESSAGES, ASK_PIN_COLORS, ASK_TEST_IDS } from "../../../../constants/wowAsk";

interface AskPickRowProps {
  /** The number on its pin. */
  n: number;
  name: string;
  /** After the name, quieter: an NPC's <title>. */
  subtitle?: string;
  /** Under the name, each its own line. */
  lines: readonly string[];
  selected: boolean;
  onPress: () => void;
  /** Beside the row, outside the button: where its facts come from. */
  badge?: ReactNode;
}

/** One numbered spot on a card: pick it to mark it on the card's map and get a link to it. */
export default function AskPickRow({ n, name, subtitle, lines, selected, onPress, badge }: AskPickRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const isLargeText = useLargeText();
  return (
    <View style={{ flexDirection: isLargeText ? "column" : "row", alignItems: isLargeText ? "stretch" : "center", gap: spacing.xs }}>
      <Pressable
        accessibilityLabel={ASK_MESSAGES.rowLabel(n, subtitle ? `${name} ${subtitle}` : name, lines)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={onPress}
        style={({ pressed }) => ({
          flex: isLargeText ? undefined : 1,
          minHeight: MIN_TOUCH_TARGET,
          flexDirection: "row",
          alignItems: "flex-start",
          gap: spacing.sm,
          padding: spacing.sm,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: selected ? colors.primary : "transparent",
          backgroundColor: selected ? colors.muted : undefined,
          opacity: pressed ? PRESSED_OPACITY : 1,
        })}
        testID={ASK_TEST_IDS.row}
      >
        <View
          importantForAccessibility="no-hide-descendants"
          style={{ width: ASK_LAYOUT.rowBadgeSize, height: ASK_LAYOUT.rowBadgeSize, alignItems: "center", justifyContent: "center", borderRadius: ASK_LAYOUT.rowBadgeSize, backgroundColor: selected ? ASK_PIN_COLORS.selected : ASK_PIN_COLORS.pin }}
        >
          <Text maxFontSizeMultiplier={ASK_LAYOUT.pinMaxFontScale} style={{ fontSize: fontSize.xs, fontWeight: "700", color: selected ? ASK_PIN_COLORS.numberOnDark : ASK_PIN_COLORS.numberOnLight }}>
            {n}
          </Text>
        </View>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
            {name}
            {subtitle ? <Text style={{ fontWeight: "400", color: colors.mutedForeground }}>{` ${subtitle}`}</Text> : null}
          </Text>
          {lines.map((line) => (
            <Text key={line} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
              {line}
            </Text>
          ))}
        </View>
      </Pressable>
      {badge}
    </View>
  );
}
