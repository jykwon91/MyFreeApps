import type { Game } from "@mygamingassistant/api-client/types/game";
import { LINK_MESSAGES, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { EXTERNAL_LINK_GLYPH, GAMES_MESSAGES, IN_APP_LINK_GLYPH } from "../../constants/gameBoard";
import { gameTagline } from "../../utils/gameLinks";

interface GameCardProps {
  game: Game;
  /** True when the card leaves the app for the website, as a companion game's does. */
  opensWebsite: boolean;
  onPress: () => void;
}

/** One game on the Games tab: its name and what it offers. */
export default function GameCard({ game, opensWebsite, onPress }: GameCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const tagline = gameTagline(game);
  return (
    <Pressable
      accessibilityHint={opensWebsite ? LINK_MESSAGES.opensBrowser : undefined}
      accessibilityLabel={tagline ? `${game.name}, ${tagline}` : game.name}
      accessibilityRole={opensWebsite ? "link" : "button"}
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
        {tagline ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{tagline}</Text> : null}
        {opensWebsite ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GAMES_MESSAGES.opensWebsiteCaption}</Text> : null}
      </View>
      <Text importantForAccessibility="no" style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
        {opensWebsite ? EXTERNAL_LINK_GLYPH : IN_APP_LINK_GLYPH}
      </Text>
    </Pressable>
  );
}
