import type { Game, Lineup } from "@mygamingassistant/api-client/types/game";
import { lineupExtraTitle, sideLabel, utilityLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { Chip, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { lineupHeading } from "../../utils/lineupLabels";
import { sideTone } from "../../utils/sideTone";
import PinToggle from "./PinToggle";
import RoundModeStill from "./RoundModeStill";

interface RoundModeCardProps {
  lineup: Lineup;
  game: Game | undefined;
  /** Opens the lineup's screen. */
  onPress: () => void;
  /** Takes the lineup off the pins. */
  onUnpin: () => void;
}

/** One pinned lineup in round mode: its stand and landing stills the width of the screen, its name, side and utility, and the pin to take it back. */
export default function RoundModeCard({ lineup, game, onPress, onUnpin }: RoundModeCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const heading = lineupHeading(lineup);
  const side = sideLabel(lineup.side, game);
  const utility = utilityLabel(lineup.utility_type);
  const extraTitle = lineupExtraTitle(lineup);
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}>
      <Pressable
        accessibilityLabel={`${heading}, ${utility}, ${side}${extraTitle ? `, ${extraTitle}` : ""}`}
        accessibilityRole="button"
        onPress={onPress}
        style={{ minHeight: MIN_TOUCH_TARGET, gap: spacing.sm }}
      >
        <RoundModeStill url={lineup.stand_screenshot_url} />
        <RoundModeStill url={lineup.landing_screenshot_url} />
        <View style={{ gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>{heading}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            <Chip label={side} tone={sideTone(lineup.side)} />
            <Chip label={utility} />
          </View>
          {extraTitle ? <Text style={{ fontSize: fontSize.sm, fontStyle: "italic", color: colors.mutedForeground }}>{extraTitle}</Text> : null}
        </View>
      </Pressable>
      <View style={{ alignItems: "flex-end" }}>
        <PinToggle isPinned lineupName={heading} onToggle={onUnpin} />
      </View>
    </View>
  );
}
