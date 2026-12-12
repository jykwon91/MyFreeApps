import clsx from "clsx";
import { ChevronRight, Trophy } from "lucide-react";
import { BOARD_TILE, BOARD_TILE_ON, CLASS_NAME_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import { LEADERBOARD_COPY } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import { memberClassStyle } from "@mygamingassistant/api-client/wow/lib/guild/memberClassStyle";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import { isFactionBoard } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import type { BoardLeader } from "@mygamingassistant/api-client/wow/types/guild/boardLeader";
import type { LeaderboardBoard } from "@mygamingassistant/api-client/wow/types/guild/leaderboardBoard";

interface GuildBoardTileProps {
  board: LeaderboardBoard;
  leader: BoardLeader | null;
  on: boolean;
  onPick: (id: string) => void;
}

/** One leaderboard as a button: its name, and who leads it. */
export default function GuildBoardTile({ board, leader, on, onPick }: GuildBoardTileProps) {
  const copy = LEADERBOARD_COPY.tiles;
  return (
    <button type="button" aria-pressed={on} onClick={() => onPick(board.id)} className={clsx(BOARD_TILE, on && BOARD_TILE_ON)}>
      <span className="flex items-start justify-between gap-1 text-sm font-semibold">
        {board.label}
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
      </span>
      {leader ? (
        <span className="flex items-center gap-1.5 text-xs">
          <Trophy aria-hidden className="h-3.5 w-3.5 shrink-0 text-[#F2C94C]" />
          <span className={clsx("truncate font-medium", CLASS_NAME_TEXT)} style={memberClassStyle(leader.entry.member.class_name)}>
            {memberFullName(leader.entry.member)}
          </span>
          {leader.tiedWith > 0 ? <span className="shrink-0 text-muted-foreground">{copy.tied(leader.tiedWith)}</span> : null}
          <span className="ml-auto shrink-0 pl-1 font-bold tabular-nums">{leader.entry.display}</span>
        </span>
      ) : (
        <span className="text-xs text-muted-foreground">{isFactionBoard(board) ? copy.faction : copy.nobody}</span>
      )}
    </button>
  );
}
