import type { Game, Lineup } from "@mygamingassistant/api-client/types/game";
import { Chip, LINK_MESSAGES, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { EXTERNAL_LINK_GLYPH } from "../../constants/gameBoard";
import { lineupExtraTitle, sideLabel, utilityLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { SIDE_TONE } from "../../constants/mapBoardLayout";
import { lineupHeading } from "../../utils/lineupLabels";
import LineupThumb from "./LineupThumb";

interface LineupRowProps {
  lineup: Lineup;
  game: Game | undefined;
  /** Opens the lineup on the website. */
  onPress: () => void;
}

/** One lineup: where it's thrown from and lands, its side and utility, and the stand and landing stills. */
export default function LineupRow({ lineup, game, onPress }: LineupRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const heading = lineupHeading(lineup);
  const side = sideLabel(lineup.side, game);
  const utility = utilityLabel(lineup.utility_type);
  const technique = lineup.technique?.trim() || null;
  const extraTitle = lineupExtraTitle(lineup);
  return (
    <Pressable
      accessibilityHint={LINK_MESSAGES.opensBrowser}
      accessibilityLabel={`${heading}, ${utility}, ${side}${technique ? `, ${technique}` : ""}${extraTitle ? `, ${extraTitle}` : ""}`}
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingVertical: spacing.sm,
        backgroundColor: pressed ? colors.muted : undefined,
      })}
    >
      <View style={{ gap: spacing.xs }}>
        <LineupThumb url={lineup.stand_screenshot_url} />
        <LineupThumb url={lineup.landing_screenshot_url} />
      </View>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{heading}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
          <Chip label={side} tone={lineup.side && lineup.side !== "any" ? SIDE_TONE[lineup.side] : "neutral"} />
          <Chip label={utility} />
        </View>
        {technique ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{technique}</Text> : null}
        {extraTitle ? <Text style={{ fontSize: fontSize.sm, fontStyle: "italic", color: colors.mutedForeground }}>{extraTitle}</Text> : null}
      </View>
      <Text importantForAccessibility="no" style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
        {EXTERNAL_LINK_GLYPH}
      </Text>
    </Pressable>
  );
}
