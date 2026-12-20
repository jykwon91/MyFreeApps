import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { HERBS_SHOWN } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringConfig";

/** Placeholder for the herb ranking: the same list and card shape as `GoldHerbRow`, one per herb shown. */
export default function GoldHerbsSkeleton() {
  return (
    <ol
      className="space-y-3 list-none"
      role="list"
      aria-busy="true"
      aria-label={GOLD_COPY.herbs.loading}
      data-testid="gold-herbs-skeleton"
    >
      {Array.from({ length: HERBS_SHOWN }, (_, i) => (
        <li key={i} className="rounded-xl border bg-card p-4 space-y-2" data-testid="gold-herbs-skeleton-card">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div className="h-5 w-40 max-w-full rounded bg-muted animate-pulse" aria-hidden />
            <div className="h-5 w-24 rounded bg-muted animate-pulse" aria-hidden />
          </div>
          <div className="h-4 w-64 max-w-full rounded bg-muted animate-pulse" aria-hidden />
          <div className="min-h-[44px] sm:min-h-[32px] flex items-center">
            <div className="h-4 w-24 rounded bg-muted animate-pulse" aria-hidden />
          </div>
        </li>
      ))}
    </ol>
  );
}
