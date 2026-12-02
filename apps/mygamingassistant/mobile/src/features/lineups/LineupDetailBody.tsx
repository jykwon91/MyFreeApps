import type { Game, Lineup } from "@mygamingassistant/api-client/types/game";
import { lineupExtraTitle, sideLabel, utilityLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { LINEUP_DETAIL_MESSAGES } from "../../constants/lineupDetail";
import { SIDE_TONE } from "../../constants/mapBoardLayout";
import { lineupHeading } from "../../utils/lineupLabels";
import { lineupPanes } from "../../utils/lineupPanes";
import LineupPane from "./LineupPane";

interface LineupDetailBodyProps {
  lineup: Lineup;
  game: Game | undefined;
  mapName: string | undefined;
}

/** A loaded lineup: what it is and where, then its four beats one under the other, then its notes. */
export default function LineupDetailBody({ lineup, game, mapName }: LineupDetailBodyProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const heading = lineupHeading(lineup);
  const extraTitle = lineupExtraTitle(lineup);
  const technique = lineup.technique?.trim() || null;
  const notes = lineup.notes?.trim() || null;
  const where = [game?.name, mapName].filter(Boolean).join(" · ");
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "700", color: colors.foreground }}>
          {heading}
        </Text>
        {where ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{where}</Text> : null}
        {extraTitle ? <Text style={{ fontSize: fontSize.sm, fontStyle: "italic", color: colors.mutedForeground }}>{extraTitle}</Text> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
        <Chip label={sideLabel(lineup.side, game)} tone={lineup.side && lineup.side !== "any" ? SIDE_TONE[lineup.side] : "neutral"} />
        <Chip label={utilityLabel(lineup.utility_type)} />
        {lineup.setup_seconds != null ? <Chip label={`${lineup.setup_seconds}s setup`} /> : null}
      </View>
      {technique ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{technique}</Text> : null}
      {lineupPanes(lineup).map((pane) => (
        <LineupPane key={pane.key} pane={pane} title={lineup.title || heading} />
      ))}
      {notes ? (
        <View style={{ gap: spacing.xs, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
            {LINEUP_DETAIL_MESSAGES.notesHeading}
          </Text>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{notes}</Text>
        </View>
      ) : null}
    </View>
  );
}
