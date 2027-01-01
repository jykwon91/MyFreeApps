import { LEADERBOARD_COPY } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import {
  boardStatus,
  gainsNote,
  isGainBoard,
  missingCount,
  noBaselineCount,
  noGainCount,
  rankBoard,
  topEntries,
  viewerIsUnranked,
} from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import { missingNote, noBaselineNote, noGainNote } from "@mygamingassistant/api-client/wow/lib/guild/leaderboardNotes";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { LeaderboardBoard } from "@mygamingassistant/api-client/wow/types/guild/leaderboardBoard";
import { useMemo } from "react";
import { GUILD_HOME_TEST_IDS } from "../../../../constants/wowGuildHome";
import GuildBoardNote from "./GuildBoardNote";
import GuildBoardStatus from "./GuildBoardStatus";
import GuildLeaderboardList from "./GuildLeaderboardList";

interface GuildStatBoardProps {
  members: readonly GuildMember[];
  board: LeaderboardBoard;
  me: string;
  /** The gains boards' window (the guild response's `gains_window_days`). */
  gainsWindowDays: number;
  /** The reader picked this board and its line is still to be read. */
  isOwed: boolean;
  onRead: () => void;
}

/** A board ranked from the guild response's members: a stat, a gain, or a profession's skill. */
export default function GuildStatBoard({ members, board, me, gainsWindowDays, isOwed, onRead }: GuildStatBoardProps) {
  const ranked = useMemo(() => rankBoard(members, board), [members, board]);
  const viewerUnranked = viewerIsUnranked(members, ranked, me);
  const missing = missingCount(members, board, ranked.length);
  const isGain = isGainBoard(board);
  const noGain = noGainCount(members, board);
  const noBaseline = noBaselineCount(members, board);
  const copy = isGain ? LEADERBOARD_COPY.gains : LEADERBOARD_COPY.other;
  return (
    <>
      <GuildBoardStatus isOwed={isOwed} onRead={onRead} text={boardStatus(board, topEntries(ranked).length, ranked.length)} testID={GUILD_HOME_TEST_IDS.status} />
      {isGain ? <GuildBoardNote text={gainsNote(gainsWindowDays)} /> : null}
      <GuildLeaderboardList
        empty={isGain ? LEADERBOARD_COPY.gains.empty : LEADERBOARD_COPY.other.empty(board.label)}
        key={board.id}
        label={LEADERBOARD_COPY.list.boardLabel(board.label)}
        me={me}
        ranked={ranked}
        showBar={board.showBar}
        viewerNote={viewerUnranked ? copy.viewerUnranked : null}
      />
      {noGain > 0 ? <GuildBoardNote text={noGainNote(noGain)} /> : null}
      {noBaseline > 0 ? <GuildBoardNote text={noBaselineNote(noBaseline)} /> : null}
      {missing > 0 ? <GuildBoardNote text={missingNote(missing)} /> : null}
    </>
  );
}
