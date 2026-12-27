import type { Game, Lineup } from "@mygamingassistant/api-client/types/game";
import { Chip, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { IN_APP_LINK_GLYPH } from "../../constants/gameBoard";
import { FOCUSED_ROW_BAR } from "../../constants/mapBoardLayout";
import { lineupExtraTitle, sideLabel, utilityLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { lineupHeading } from "../../utils/lineupLabels";
import { sideTone } from "../../utils/sideTone";
import LineupThumb from "./LineupThumb";
import PinToggle from "./PinToggle";

interface LineupRowProps {
  lineup: Lineup;
  game: Game | undefined;
  /** The board was opened on this lineup (from its own screen's map link), so it stands out. */
  isFocused?: boolean;
  /** Opens the lineup's screen. */
  onPress: () => void;
  /** Gives the row a pin button, pinned or not; a row without it has none. */
  pin?: { isPinned: boolean; onToggle: () => void };
}

/** One lineup: where it's thrown from and lands, its side and utility, and the stand and landing stills. */
export default function LineupRow({ lineup, game, isFocused = false, onPress, pin }: LineupRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const heading = lineupHeading(lineup);
  const side = sideLabel(lineup.side, game);
  const utility = utilityLabel(lineup.utility_type);
  const technique = lineup.technique?.trim() || null;
  const extraTitle = lineupExtraTitle(lineup);
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Pressable
        accessibilityLabel={`${heading}, ${utility}, ${side}${technique ? `, ${technique}` : ""}${extraTitle ? `, ${extraTitle}` : ""}`}
        accessibilityRole="button"
        accessibilityState={{ selected: isFocused }}
        onPress={onPress}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: MIN_TOUCH_TARGET,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.md,
          paddingVertical: spacing.sm,
          backgroundColor: pressed ? colors.muted : undefined,
          borderLeftWidth: isFocused ? FOCUSED_ROW_BAR : 0,
          borderLeftColor: colors.primary,
          paddingLeft: isFocused ? spacing.sm : 0,
        })}
      >
        <View style={{ gap: spacing.xs }}>
          <LineupThumb url={lineup.stand_screenshot_url} />
          <LineupThumb url={lineup.landing_screenshot_url} />
        </View>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{heading}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            <Chip label={side} tone={sideTone(lineup.side)} />
            <Chip label={utility} />
          </View>
          {technique ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{technique}</Text> : null}
          {extraTitle ? <Text style={{ fontSize: fontSize.sm, fontStyle: "italic", color: colors.mutedForeground }}>{extraTitle}</Text> : null}
        </View>
        <Text importantForAccessibility="no" style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
          {IN_APP_LINK_GLYPH}
        </Text>
      </Pressable>
      {pin ? <PinToggle isPinned={pin.isPinned} lineupName={heading} onToggle={pin.onToggle} /> : null}
    </View>
  );
}
