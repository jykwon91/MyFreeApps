import { useGetGuildReputationsQuery } from "@mygamingassistant/api-client/wow/api/wowGuildApi";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { LEADERBOARD_COPY } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import { useFactionParam } from "@mygamingassistant/api-client/wow/hooks/useFactionParam";
import { topEntries, viewerIsUnranked } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import { factionUnrankedNote, rankStandings, standingStatus } from "@mygamingassistant/api-client/wow/lib/guild/guildStandings";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { LeaderboardBoard } from "@mygamingassistant/api-client/wow/types/guild/leaderboardBoard";
import { SectionError, useTheme } from "@platform/mobile";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { REFRESHING_OPACITY } from "../../../../constants/wowFade";
import { GUILD_HOME_TEST_IDS } from "../../../../constants/wowGuildHome";
import GuildBoardNote from "./GuildBoardNote";
import GuildBoardStatus from "./GuildBoardStatus";
import GuildFactionPicker from "./GuildFactionPicker";
import GuildFactionSkeleton from "./GuildFactionSkeleton";
import GuildLeaderboardList from "./GuildLeaderboardList";

interface GuildFactionBoardProps {
  slug: string;
  members: readonly GuildMember[];
  board: LeaderboardBoard;
  me: string;
  /** The reader picked this board and its line is still to be read. */
  isOwed: boolean;
  onRead: () => void;
  /** When the guild last loaded: a pull to refresh that got a new answer asks for the standings again. */
  guildLoadedAt: number;
}

/** "One faction's standing": members ranked by their standing with the faction picked (`?faction=`), which loads on its own. */
export default function GuildFactionBoard({ slug, members, board, me, isOwed, onRead, guildLoadedAt }: GuildFactionBoardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { faction, setFaction } = useFactionParam();
  // `data` keeps the last answer while another faction loads, so the list stays (dimmed) instead of jumping;
  // `currentData` is only ever the answer for the faction asked for now.
  const { data, currentData, isFetching, isError, refetch } = useGetGuildReputationsQuery({ slug, faction });
  // A faction picked from the picker: its ranking is read once, when its own answer is in (not the previous faction's, which stays on screen, dimmed, meanwhile).
  const [pickedFaction, setPickedFaction] = useState<number | null>(null);
  const isFactionOwed = pickedFaction !== null && !isFetching && currentData?.faction_id === pickedFaction;
  const pickFaction = useCallback((id: number) => {
    setFaction(id);
    setPickedFaction(id);
  }, [setFaction]);
  const readStatus = useCallback(() => {
    onRead();
    setPickedFaction(null);
  }, [onRead]);
  const seenGuild = useRef(guildLoadedAt);
  useEffect(() => {
    if (seenGuild.current === guildLoadedAt) return;
    seenGuild.current = guildLoadedAt;
    void refetch();
  }, [guildLoadedAt, refetch]);
  // A faction nobody has met (an old link) falls back to the default: say so in the route too.
  useEffect(() => {
    if (faction !== null && currentData && currentData.faction_id !== faction) setFaction(currentData.faction_id);
  }, [faction, currentData, setFaction]);

  const ranked = useMemo(() => (data ? rankStandings(members, data.standings) : []), [members, data]);
  const chosen = data?.factions.find((each) => each.id === data.faction_id) ?? null;
  const unranked = members.length - ranked.length;
  const viewerUnranked = viewerIsUnranked(members, ranked, me);
  const isLoaded = data !== undefined && !isError;
  const hasNoFactions = isLoaded && data.factions.length === 0;
  // A first load that failed has no factions to pick from: the error and its retry stand alone, not beside a disabled "Loading factions…" picker.
  const isFirstLoadFailed = isError && data === undefined;
  return (
    <View accessibilityState={{ busy: isFetching }} style={{ gap: spacing.md }}>
      {hasNoFactions || isFirstLoadFailed ? null : <GuildFactionPicker factions={data?.factions ?? null} onChange={pickFaction} value={faction ?? data?.faction_id ?? null} />}
      {data === undefined && !isError ? <GuildFactionSkeleton /> : null}
      {isError ? (
        <View testID={GUILD_HOME_TEST_IDS.factionError}>
          <SectionError isRetrying={isFetching} message={LEADERBOARD_COPY.faction.problem} onRetry={refetch} retryingLabel={GUILD_NOTICE_COPY.retrying} retryLabel={GUILD_NOTICE_COPY.retry} />
        </View>
      ) : null}
      {hasNoFactions ? <Text style={{ padding: spacing.md, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.inputBorder, fontSize: fontSize.md, color: colors.foreground }}>{LEADERBOARD_COPY.faction.empty}</Text> : null}
      {isLoaded && chosen ? (
        <View style={{ gap: spacing.md, opacity: isFetching ? REFRESHING_OPACITY : 1 }}>
          <GuildBoardStatus isOwed={isOwed || isFactionOwed} onRead={readStatus} testID={GUILD_HOME_TEST_IDS.status} text={standingStatus(board.label, chosen.name, topEntries(ranked).length, ranked.length)} />
          <GuildLeaderboardList
            empty={LEADERBOARD_COPY.faction.empty}
            key={chosen.id}
            label={LEADERBOARD_COPY.list.standingLabel(chosen.name)}
            me={me}
            ranked={ranked}
            showBar={board.showBar}
            viewerNote={viewerUnranked ? LEADERBOARD_COPY.faction.viewerUnranked(chosen.name) : null}
          />
          {unranked > 0 ? <GuildBoardNote text={factionUnrankedNote(unranked, chosen.name)} /> : null}
        </View>
      ) : null}
    </View>
  );
}
