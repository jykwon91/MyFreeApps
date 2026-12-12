import { GUILD_FIRSTS_SKELETON_CARDS, GUILD_FIRSTS_SKELETON_CHIPS } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { FIRSTS_GRID, FIRSTS_SECTION } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";

/** The Firsts showcase while the guild loads: heading and tagline, a grid of big cards, and the "up for grabs" chips. */
export default function GuildFirstsSkeleton() {
  return (
    <div className={FIRSTS_SECTION} data-testid="guild-firsts-skeleton">
      <div className="space-y-1.5">
        <div className="h-7 w-32 rounded bg-muted animate-pulse" />
        {/* The tagline wraps to two lines on a phone. */}
        <div className="h-10 w-full max-w-2xl rounded bg-muted animate-pulse sm:h-5" />
      </div>
      <div className={FIRSTS_GRID}>
        {Array.from({ length: GUILD_FIRSTS_SKELETON_CARDS }, (_, i) => (
          <div key={i} className="h-[260px] rounded-xl bg-muted animate-pulse sm:h-[308px]" />
        ))}
      </div>
      <div className="space-y-1.5">
        <div className="h-5 w-28 rounded bg-muted animate-pulse" />
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: GUILD_FIRSTS_SKELETON_CHIPS }, (_, i) => (
            <div key={i} className="h-7 w-28 rounded-full bg-muted animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  );
}
