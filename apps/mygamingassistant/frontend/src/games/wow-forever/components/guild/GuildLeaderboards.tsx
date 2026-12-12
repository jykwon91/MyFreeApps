import { Swords } from "lucide-react";
import { useId, useRef } from "react";
import GuildFactionBoard from "@/games/wow-forever/components/guild/GuildFactionBoard";
import GuildBoardTiles from "@/games/wow-forever/components/guild/GuildBoardTiles";
import GuildStatBoard from "@/games/wow-forever/components/guild/GuildStatBoard";
import { ARENA_HEADING } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { HALL_HEADING, HALL_SECTION } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import { useLeaderboardParams } from "@mygamingassistant/api-client/wow/hooks/useLeaderboardParams";
import { isFactionBoard } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import { revealBelow } from "@/games/wow-forever/utils/revealBelow";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";

interface GuildLeaderboardsProps {
  slug: string;
  members: readonly GuildMember[];
  /** The gains boards' window (the guild response's ``gains_window_days``). */
  gainsWindowDays: number;
}

/** The Arena, the guild's leaderboards: a tile per board, then the picked one, its top 10 (ties kept), the viewer's own row pinned below. */
export default function GuildLeaderboards({ slug, members, gainsWindowDays }: GuildLeaderboardsProps) {
  const headingId = useId();
  const { board, me, setBoard } = useLeaderboardParams(members);
  const results = useRef<HTMLDivElement>(null);
  const pick = (id: string) => {
    setBoard(id);
    revealBelow(results.current);
  };

  return (
    <section aria-labelledby={headingId} className={HALL_SECTION}>
      <h2 id={headingId} className={HALL_HEADING}>
        <Swords aria-hidden className="h-5 w-5 text-red-500" />
        {ARENA_HEADING}
      </h2>
      <GuildBoardTiles members={members} board={board} onPick={pick} />
      <div ref={results} className="scroll-mt-3 space-y-3">
        {isFactionBoard(board) ? (
          <GuildFactionBoard slug={slug} members={members} board={board} me={me} />
        ) : (
          <GuildStatBoard members={members} board={board} me={me} gainsWindowDays={gainsWindowDays} />
        )}
      </div>
    </section>
  );
}
