import { CHAMPION_RIBBON } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { LEADERBOARD_COPY } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import type { LeaderboardEntry } from "@mygamingassistant/api-client/wow/types/guild/leaderboardEntry";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_HOME_COLORS, GUILD_HOME_TEST_IDS, GUILD_TINT } from "../../../../constants/wowGuildHome";
import GuildMemberName from "../GuildMemberName";
import GuildLeaderboardBar from "./GuildLeaderboardBar";
import GuildRankMedal from "./GuildRankMedal";

interface GuildLeaderboardRowProps {
  entry: LeaderboardEntry;
  /** The viewer's own character. */
  isMine: boolean;
  /** The bar's width against the leader; null on a board without bars. */
  barPercent: number | null;
  testID?: string;
}

/** One ranked member: a medal, the class-coloured name (the first place is called Champion; the viewer's is marked "You"), class and how it was reached, their number, and a bar against the leader. */
export default function GuildLeaderboardRow({ entry, isMine, barPercent, testID = GUILD_HOME_TEST_IDS.row }: GuildLeaderboardRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const isChampion = entry.rank === 1;
  // "Mage · since Nov 12" on a gains board, "Mage · 6,550 / 12,000" on a standing; the class alone elsewhere.
  const subline = [entry.member.class_name, entry.detail].filter(Boolean).join(" · ");
  let border: string = colors.border;
  if (isMine) border = colors.primary;
  else if (isChampion) border = GUILD_HOME_COLORS.goldDeep;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        padding: spacing.md,
        borderWidth: isMine || isChampion ? 2 : 1,
        borderRadius: radius.md,
        borderColor: border,
        backgroundColor: isChampion && !isMine ? `${GUILD_HOME_COLORS.gold}${GUILD_TINT.faint}` : colors.card,
      }}
      testID={testID}
    >
      <GuildRankMedal rank={entry.rank} tied={entry.tied} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
          <GuildMemberName member={entry.member} />
          {isMine ? <Chip label={LEADERBOARD_COPY.list.you} tone="info" /> : null}
          {isChampion ? <Text style={{ fontSize: fontSize.xs, fontWeight: "700", color: colors.foreground, textTransform: "uppercase" }}>{CHAMPION_RIBBON}</Text> : null}
        </View>
        {subline ? <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{subline}</Text> : null}
        {barPercent === null ? null : <GuildLeaderboardBar percent={barPercent} />}
      </View>
      <Text style={{ fontSize: isChampion ? fontSize.lg : fontSize.md, fontWeight: "700", color: colors.foreground, fontVariant: ["tabular-nums"] }}>{entry.display}</Text>
    </View>
  );
}
