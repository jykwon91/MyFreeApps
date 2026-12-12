import { useId, useMemo } from "react";
import GuildBoardTile from "@/games/wow-forever/components/guild/GuildBoardTile";
import { BOARD_TILE_ROW } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import { LEADERBOARD_COPY } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import { boardGroups, boardLeader } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { LeaderboardBoard } from "@mygamingassistant/api-client/wow/types/guild/leaderboardBoard";

interface GuildBoardTilesProps {
  members: readonly GuildMember[];
  board: LeaderboardBoard;
  onPick: (id: string) => void;
}

/** Every leaderboard at once, grouped by category, each tile naming its leader. */
export default function GuildBoardTiles({ members, board, onPick }: GuildBoardTilesProps) {
  const id = useId();
  const groups = useMemo(
    () => boardGroups().map(([name, boards]) => [name, boards.map((b) => ({ board: b, leader: boardLeader(members, b) }))] as const),
    [members],
  );
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">{LEADERBOARD_COPY.tiles.hint}</p>
      {groups.map(([name, tiles], i) => (
        <div key={name} role="group" aria-labelledby={`${id}-${i}`}>
          <h3 id={`${id}-${i}`} className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            {name}
          </h3>
          <div className={BOARD_TILE_ROW}>
            {tiles.map((tile) => (
              <GuildBoardTile key={tile.board.id} board={tile.board} leader={tile.leader} on={tile.board.id === board.id} onPick={onPick} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
