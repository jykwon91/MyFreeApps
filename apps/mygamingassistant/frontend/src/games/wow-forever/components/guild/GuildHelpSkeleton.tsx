import GuildMatchCardsSkeleton from "@/games/wow-forever/components/guild/GuildMatchCardsSkeleton";
import GuildSkeletonCard from "@/games/wow-forever/components/guild/GuildSkeletonCard";

/** The Help each other tab while it loads: the type chips, the Made by and Help for pickers, and three placeholder cards. */
export default function GuildHelpSkeleton() {
  return (
    <GuildSkeletonCard testId="guild-help-skeleton">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[88, 96, 112].map((w) => (
          <div key={w} className={`h-9 w-${w / 4} shrink-0 rounded-full bg-muted animate-pulse`} style={{ width: w }} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:max-w-xl">
        {["by", "for"].map((k) => (
          <div key={k} className="space-y-1">
            <div className="h-4 w-16 rounded bg-muted animate-pulse" />
            <div className="h-11 rounded-md bg-muted animate-pulse" />
          </div>
        ))}
      </div>
      <GuildMatchCardsSkeleton />
    </GuildSkeletonCard>
  );
}
