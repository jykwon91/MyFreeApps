import { LEADERBOARD_COPY } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import { topEntries } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import { barPercent } from "@mygamingassistant/api-client/wow/lib/guild/leaderboardBar";
import type { LeaderboardEntry } from "@mygamingassistant/api-client/wow/types/guild/leaderboardEntry";
import { LoadingButton, useTheme } from "@platform/mobile";
import { useContext, useRef, useState, type ComponentRef } from "react";
import { Text, View } from "react-native";
import { GUILD_MESSAGES } from "../../../../constants/wowGuild";
import { GUILD_BOARD_STEP, GUILD_HOME_TEST_IDS } from "../../../../constants/wowGuildHome";
import { ScrollBackContext } from "../../shared/ScrollBackContext";
import GuildLeaderboardRow from "./GuildLeaderboardRow";

interface GuildLeaderboardListProps {
  /** Every ranked entry, best first. */
  ranked: readonly LeaderboardEntry[];
  /** The list's accessible name ("Honorable kills leaderboard"). */
  label: string;
  /** Shown in place of the list when nobody is ranked. */
  empty: string;
  /** The highlighted character's slug; "" for none. */
  me: string;
  /** Why the viewer's character isn't ranked, when it's in the guild but not on the board; null otherwise. */
  viewerNote: string | null;
  /** Rows show a bar against the leader's number. */
  showBar: boolean;
}

/**
 * A board's top 10 (ties kept) as rows in reading order (1st, 2nd, 3rd…), more of them a step at a time, the viewer's own row pinned
 * below when it's out of view; `empty` when nobody is ranked. Give it a `key` per board so the extra rows fold away when the board changes.
 */
export default function GuildLeaderboardList({ ranked, label, empty, me, viewerNote, showBar }: GuildLeaderboardListProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const top = topEntries(ranked).length;
  const [visible, setVisible] = useState(top);
  const scrollBack = useContext(ScrollBackContext);
  const topRef = useRef<ComponentRef<typeof View>>(null);
  const shown = ranked.slice(0, visible);
  const mine = ranked.find((entry) => entry.member.slug === me);
  const pinned = mine && !shown.includes(mine) ? mine : null;
  const leader = ranked[0]?.value ?? 0;
  const bar = (entry: LeaderboardEntry) => (showBar ? barPercent(entry.value, leader) : null);
  const remaining = ranked.length - visible;

  function showFewer() {
    // Folding takes the rows away from above the button: the reader would be left further down the page.
    if (topRef.current) scrollBack(topRef.current);
    setVisible(top);
  }

  return (
    <View collapsable={false} ref={topRef} style={{ gap: spacing.md }}>
      {ranked.length === 0 ? (
        <Text style={{ padding: spacing.md, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.inputBorder, fontSize: fontSize.md, color: colors.foreground }}>{empty}</Text>
      ) : (
        <View accessibilityLabel={label} accessibilityRole="list" style={{ gap: spacing.sm }} testID={GUILD_HOME_TEST_IDS.list}>
          {shown.map((entry) => (
            <GuildLeaderboardRow barPercent={bar(entry)} entry={entry} isMine={entry.member.slug === me} key={entry.member.slug} />
          ))}
        </View>
      )}
      {pinned ? (
        <View style={{ gap: spacing.sm }} testID={GUILD_HOME_TEST_IDS.pinned}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.xs, fontWeight: "600", color: colors.mutedForeground, textTransform: "uppercase" }}>{LEADERBOARD_COPY.list.yourRank}</Text>
          <View accessibilityLabel={LEADERBOARD_COPY.list.yourCharacter} accessibilityRole="list">
            <GuildLeaderboardRow barPercent={bar(pinned)} entry={pinned} isMine testID={GUILD_HOME_TEST_IDS.pinnedRow} />
          </View>
        </View>
      ) : null}
      {viewerNote ? <Text style={{ padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.muted, fontSize: fontSize.sm, color: colors.mutedForeground }}>{viewerNote}</Text> : null}
      {remaining > 0 ? (
        <LoadingButton onPress={() => setVisible(visible + GUILD_BOARD_STEP)} testID={GUILD_HOME_TEST_IDS.more} variant="secondary">
          {GUILD_MESSAGES.more(Math.min(GUILD_BOARD_STEP, remaining))}
        </LoadingButton>
      ) : null}
      {visible > top ? (
        <LoadingButton onPress={showFewer} testID={GUILD_HOME_TEST_IDS.less} variant="secondary">
          {LEADERBOARD_COPY.list.showTop}
        </LoadingButton>
      ) : null}
    </View>
  );
}
