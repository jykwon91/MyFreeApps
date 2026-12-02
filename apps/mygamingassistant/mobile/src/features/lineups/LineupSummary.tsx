import type { Game, Lineup } from "@mygamingassistant/api-client/types/game";
import { lineupExtraTitle, sideLabel, utilityLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { lineupHeading } from "../../utils/lineupLabels";
import { sideTone } from "../../utils/sideTone";

interface LineupSummaryProps {
  lineup: Lineup;
  game: Game | undefined;
  mapName: string | undefined;
}

/** What a lineup is and where: its heading, game and map, side, utility, setup time and technique. */
export default function LineupSummary({ lineup, game, mapName }: LineupSummaryProps) {
  const { colors, spacing, fontSize } = useTheme();
  const extraTitle = lineupExtraTitle(lineup);
  const technique = lineup.technique?.trim() || null;
  const where = [game?.name, mapName].filter(Boolean).join(" · ");
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "700", color: colors.foreground }}>
          {lineupHeading(lineup)}
        </Text>
        {where ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{where}</Text> : null}
        {extraTitle ? <Text style={{ fontSize: fontSize.sm, fontStyle: "italic", color: colors.mutedForeground }}>{extraTitle}</Text> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
        <Chip label={sideLabel(lineup.side, game)} tone={sideTone(lineup.side)} />
        <Chip label={utilityLabel(lineup.utility_type)} />
        {lineup.setup_seconds != null ? <Chip label={`${lineup.setup_seconds}s setup`} /> : null}
      </View>
      {technique ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{technique}</Text> : null}
    </View>
  );
}
