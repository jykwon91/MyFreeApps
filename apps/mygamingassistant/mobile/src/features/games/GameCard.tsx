import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { IN_APP_LINK_GLYPH } from "../../constants/gameBoard";
import { CARD_TITLE_MAX_FONT_SCALE, GAME_NAME_LINE_HEIGHT, GAME_TAGLINE_LINE_HEIGHT } from "../../constants/mapBoardLayout";

interface GameCardProps {
  name: string;
  tagline: string;
  onPress: () => void;
}

/** One game on the Games tab: its name and what it offers. */
export default function GameCard({ name, tagline, onPress }: GameCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityLabel={`${name}, ${tagline}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        padding: spacing.lg,
        borderWidth: 1,
        borderRadius: radius.md,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.muted : colors.card,
      })}
    >
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text maxFontSizeMultiplier={CARD_TITLE_MAX_FONT_SCALE} style={{ fontSize: fontSize.lg, lineHeight: GAME_NAME_LINE_HEIGHT, fontWeight: "600", color: colors.foreground }}>{name}</Text>
        <Text style={{ fontSize: fontSize.sm, lineHeight: GAME_TAGLINE_LINE_HEIGHT, color: colors.mutedForeground }}>{tagline}</Text>
      </View>
      <Text importantForAccessibility="no" style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
        {IN_APP_LINK_GLYPH}
      </Text>
    </Pressable>
  );
}
