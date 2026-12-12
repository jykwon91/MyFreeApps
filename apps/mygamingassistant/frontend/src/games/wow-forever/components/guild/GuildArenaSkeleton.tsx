import GuildPodiumSkeleton from "@/games/wow-forever/components/guild/GuildPodiumSkeleton";
import GuildSkeletonCard from "@/games/wow-forever/components/guild/GuildSkeletonCard";
import { BOARD_TILE_ROW } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import { boardGroups } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";

/** The Arena (top of the Home tab) while it loads: board tiles, podium and rows. */
export default function GuildArenaSkeleton() {
  return (
    <GuildSkeletonCard testId="guild-leaderboard-skeleton">
      {boardGroups().map(([name, boards]) => (
        <div key={name} className="space-y-1">
          <div className="h-4 w-20 rounded bg-muted animate-pulse" />
          <div className={BOARD_TILE_ROW}>
            {boards.map((board) => (
              <div key={board.id} className="h-[72px] w-[72%] shrink-0 rounded-xl bg-muted animate-pulse sm:w-auto" />
            ))}
          </div>
        </div>
      ))}
      <GuildPodiumSkeleton />
      <div className="h-[62px] rounded-xl bg-muted animate-pulse" />
    </GuildSkeletonCard>
  );
}
