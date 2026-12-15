import GuildSkeletonCard from "@/games/wow-forever/components/guild/GuildSkeletonCard";

/** The Resistance fights section while it loads: its intro, the school chips, the fight and two cards' room. */
export default function GuildResistSkeleton() {
  return (
    <GuildSkeletonCard testId="guild-resist-skeleton">
      <div className="h-10 rounded bg-muted animate-pulse" />
      <div className="flex gap-2">
        {[64, 76, 64].map((width, i) => (
          <div key={i} className="h-11 shrink-0 rounded-full bg-muted animate-pulse" style={{ width }} />
        ))}
      </div>
      <div className="space-y-1.5">
        <div className="h-4 w-48 rounded bg-muted animate-pulse" />
        <div className="h-4 w-64 max-w-full rounded bg-muted animate-pulse" />
        <div className="h-11 w-56 rounded bg-muted animate-pulse" />
      </div>
      <div className="h-24 rounded-lg bg-muted animate-pulse" />
    </GuildSkeletonCard>
  );
}
