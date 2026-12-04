import { Swords } from "lucide-react";
import { useId } from "react";
import GuildArchivedRaces from "@/games/wow-forever/components/guild/GuildArchivedRaces";
import GuildFactionBoard from "@/games/wow-forever/components/guild/GuildFactionBoard";
import GuildLeaderboardPicker from "@/games/wow-forever/components/guild/GuildLeaderboardPicker";
import GuildStatBoard from "@/games/wow-forever/components/guild/GuildStatBoard";
import { ARCHIVED_RACES } from "@mygamingassistant/api-client/wow/data/guild/archivedRaces";
import { ARENA_HEADING } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { HALL_HEADING, HALL_SECTION } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import { useLeaderboardParams } from "@mygamingassistant/api-client/wow/hooks/useLeaderboardParams";
import { isFactionBoard } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";

interface GuildLeaderboardsProps {
  slug: string;
  members: readonly GuildMember[];
  /** The gains boards' window (the guild response's ``gains_window_days``). */
  gainsWindowDays: number;
}

/** The Arena, the guild's leaderboards: one board at a time, its top 10 (ties kept), the viewer's own row pinned below. */
export default function GuildLeaderboards({ slug, members, gainsWindowDays }: GuildLeaderboardsProps) {
  const headingId = useId();
  const { board, me, setBoard } = useLeaderboardParams();
  const picker = <GuildLeaderboardPicker board={board} onChange={setBoard} />;

  return (
    <section aria-labelledby={headingId} className={HALL_SECTION}>
      <h2 id={headingId} className={HALL_HEADING}>
        <Swords aria-hidden className="h-5 w-5 text-red-500" />
        {ARENA_HEADING}
      </h2>
      {isFactionBoard(board) ? (
        <GuildFactionBoard slug={slug} members={members} board={board} me={me} picker={picker} />
      ) : (
        <GuildStatBoard members={members} board={board} me={me} gainsWindowDays={gainsWindowDays} picker={picker} />
      )}
      <GuildArchivedRaces races={ARCHIVED_RACES} />
    </section>
  );
}
