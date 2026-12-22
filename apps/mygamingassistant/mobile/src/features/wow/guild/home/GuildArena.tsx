import { ARENA_HEADING } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { isFactionBoard } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { LeaderboardBoard } from "@mygamingassistant/api-client/wow/types/guild/leaderboardBoard";
import { useTheme } from "@platform/mobile";
import Swords from "lucide-react-native/icons/swords";
import { useCallback, useContext, useEffect, useRef, useState, type ComponentRef } from "react";
import { Text, View } from "react-native";
import { GUILD_HOME_COLORS, GUILD_HOME_ICON_SIZES, GUILD_HOME_MESSAGES, GUILD_HOME_TEST_IDS } from "../../../../constants/wowGuildHome";
import { focusForScreenReader } from "../../../../utils/screenReaderFocus";
import { ScrollBackContext } from "../../shared/ScrollBackContext";
import TextLink from "../../shared/TextLink";
import GuildBoardTiles from "./GuildBoardTiles";
import GuildFactionBoard from "./GuildFactionBoard";
import GuildHallSection from "./GuildHallSection";
import GuildStatBoard from "./GuildStatBoard";

interface GuildArenaProps {
  slug: string;
  members: readonly GuildMember[];
  board: LeaderboardBoard;
  /** The viewer's character slug when it's on the roster; "" for none. */
  me: string;
  onBoard: (id: string) => void;
  /** The gains boards' window (the guild response's `gains_window_days`). */
  gainsWindowDays: number;
  /** When the guild last loaded, for the faction board to refresh with it. */
  guildLoadedAt: number;
}

/** The Arena, the guild's leaderboards: a tile per board, then the picked one, its top 10 (ties kept), the viewer's own row pinned below. */
export default function GuildArena({ slug, members, board, me, onBoard, gainsWindowDays, guildLoadedAt }: GuildArenaProps) {
  const { colors, spacing, fontSize } = useTheme();
  const scrollBack = useContext(ScrollBackContext);
  const tilesRef = useRef<ComponentRef<typeof View>>(null);
  const resultsRef = useRef<ComponentRef<typeof View>>(null);
  const headingRef = useRef<ComponentRef<typeof Text>>(null);
  const [picks, setPicks] = useState(0);
  // The board the reader picked whose line is still to be read; a refresh later never reads it again.
  const [owedBoard, setOwedBoard] = useState<string | null>(null);
  const readStatus = useCallback(() => setOwedBoard(null), []);

  // A picked tile brings the board's results to the top and the screen reader's cursor to their heading, since they are below the tiles.
  useEffect(() => {
    if (picks === 0) return;
    if (resultsRef.current) scrollBack(resultsRef.current);
    focusForScreenReader(headingRef.current);
  }, [picks, scrollBack]);

  function pick(id: string) {
    onBoard(id);
    setPicks((count) => count + 1);
    setOwedBoard(id === board.id ? null : id);
  }

  function changeBoard() {
    if (tilesRef.current) scrollBack(tilesRef.current);
  }

  return (
    <GuildHallSection icon={<Swords color={GUILD_HOME_COLORS.race} importantForAccessibility="no" size={GUILD_HOME_ICON_SIZES.heading} />} testID={GUILD_HOME_TEST_IDS.arena} title={ARENA_HEADING}>
      <View collapsable={false} ref={tilesRef}>
        <GuildBoardTiles members={members} onPick={pick} picked={board.id} />
      </View>
      <View collapsable={false} ref={resultsRef} style={{ gap: spacing.md }} testID={GUILD_HOME_TEST_IDS.results}>
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" ref={headingRef} style={{ fontSize: fontSize.lg, fontWeight: "700", color: colors.foreground }} testID={GUILD_HOME_TEST_IDS.resultsHeading}>
            {board.label}
          </Text>
          <View style={{ alignSelf: "flex-start" }} testID={GUILD_HOME_TEST_IDS.changeBoard}>
            <TextLink isAction label={GUILD_HOME_MESSAGES.changeBoard} onPress={changeBoard} />
          </View>
        </View>
        {isFactionBoard(board) ? (
          <GuildFactionBoard board={board} guildLoadedAt={guildLoadedAt} me={me} members={members} isOwed={owedBoard === board.id} onRead={readStatus} slug={slug} />
        ) : (
          <GuildStatBoard board={board} gainsWindowDays={gainsWindowDays} me={me} members={members} isOwed={owedBoard === board.id} onRead={readStatus} />
        )}
      </View>
    </GuildHallSection>
  );
}
