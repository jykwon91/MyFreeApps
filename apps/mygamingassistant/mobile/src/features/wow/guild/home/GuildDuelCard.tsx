import { HOT_RACES_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { unitCount } from "@mygamingassistant/api-client/wow/lib/guild/guildChase";
import type { HotRace } from "@mygamingassistant/api-client/wow/types/guild/hotRace";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_HOME_COLORS, GUILD_HOME_TEST_IDS, GUILD_TINT } from "../../../../constants/wowGuildHome";
import GuildDuelSide from "./GuildDuelSide";

interface GuildDuelCardProps {
  race: HotRace;
  /** The board's awarded title, or null when nobody holds one (too few ranked, or a big tie). */
  stake: string | null;
}

/** A close race as a duel: the board (and the title at stake), the leader and the runner-up one over the other around a "VS", and how far apart they are. */
export default function GuildDuelCard({ race, stake }: GuildDuelCardProps) {
  const { colors, spacing, radius, fontSize, isDark } = useTheme();
  return (
    <View
      style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 2, borderRadius: radius.md, borderColor: `${GUILD_HOME_COLORS.race}${GUILD_TINT.edge}`, backgroundColor: `${GUILD_HOME_COLORS.race}${GUILD_TINT.faint}` }}
      testID={GUILD_HOME_TEST_IDS.race}
    >
      <Text style={{ fontSize: fontSize.xs, fontWeight: "600", color: colors.mutedForeground, textAlign: "center", textTransform: "uppercase" }}>
        {stake ? `${race.board.label} · ${stake}` : race.board.label}
      </Text>
      <GuildDuelSide entry={race.leader} />
      <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ fontSize: fontSize.md, fontWeight: "900", fontStyle: "italic", color: GUILD_HOME_COLORS.raceText[isDark ? "dark" : "light"], textAlign: "center" }}>
        {HOT_RACES_COPY.versus}
      </Text>
      <GuildDuelSide entry={race.runnerUp} />
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground, textAlign: "center" }}>{HOT_RACES_COPY.apart(unitCount(race.board.id, race.gap))}</Text>
    </View>
  );
}
