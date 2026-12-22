import { useMemo } from "react";
import GuildLeaderboardList from "@/games/wow-forever/components/guild/GuildLeaderboardList";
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

interface GuildStatBoardProps {
  members: readonly GuildMember[];
  board: LeaderboardBoard;
  me: string;
  /** The gains boards' window (the guild response's ``gains_window_days``). */
  gainsWindowDays: number;
}

/** A board ranked from the guild response's members: a stat, a gain, or a profession's skill. */
export default function GuildStatBoard({ members, board, me, gainsWindowDays }: GuildStatBoardProps) {
  const ranked = useMemo(() => rankBoard(members, board), [members, board]);
  const shownCount = topEntries(ranked).length;
  const viewerUnranked = viewerIsUnranked(members, ranked, me);
  const missing = missingCount(members, board, ranked.length);
  const gains = isGainBoard(board);
  const noGain = noGainCount(members, board);
  const noBaseline = noBaselineCount(members, board);
  const copy = gains ? LEADERBOARD_COPY.gains : LEADERBOARD_COPY.other;

  return (
    <>
      <div role="status" aria-live="polite" className="text-sm text-muted-foreground">
        {boardStatus(board, shownCount, ranked.length)}
      </div>
      {gains ? <p className="text-xs text-muted-foreground">{gainsNote(gainsWindowDays)}</p> : null}
      <GuildLeaderboardList
        key={board.id}
        ranked={ranked}
        label={LEADERBOARD_COPY.list.boardLabel(board.label)}
        empty={gains ? LEADERBOARD_COPY.gains.empty : LEADERBOARD_COPY.other.empty(board.label)}
        me={me}
        viewerNote={viewerUnranked ? copy.viewerUnranked : null}
        showBar={board.showBar}
      />
      {noGain > 0 ? (
        <p className="text-xs text-muted-foreground">
          {noGainNote(noGain)}
        </p>
      ) : null}
      {noBaseline > 0 ? (
        <p className="text-xs text-muted-foreground">
          {noBaselineNote(noBaseline)}
        </p>
      ) : null}
      {missing > 0 ? (
        <p className="text-xs text-muted-foreground">
          {missingNote(missing)}
        </p>
      ) : null}
    </>
  );
}
