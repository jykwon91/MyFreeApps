import type { Game } from "@mygamingassistant/api-client/types/game";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { IN_APP_LINK_GLYPH } from "../../constants/gameBoard";
import { phoneGameTagline } from "../../utils/phoneGameTagline";

interface GameCardProps {
  game: Game;
  onPress: () => void;
}

/** One game on the Games tab: its name and what it offers. */
export default function GameCard({ game, onPress }: GameCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const tagline = phoneGameTagline(game);
  return (
    <Pressable
      accessibilityLabel={`${game.name}, ${tagline}`}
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
        <Text style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>{game.name}</Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{tagline}</Text>
      </View>
      <Text importantForAccessibility="no" style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
        {IN_APP_LINK_GLYPH}
      </Text>
    </Pressable>
  );
}
