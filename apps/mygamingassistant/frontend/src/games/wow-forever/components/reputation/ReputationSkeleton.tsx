import { REPUTATION_SKELETON_CARDS } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";

const BAR = "rounded bg-muted animate-pulse";
const ROWS_PER_CARD = 3;

/** Same shape as the loaded page: the filters card, a count, then faction cards (name, how to earn, reward rows). */
export default function ReputationSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading reputation rewards" data-testid="reputation-skeleton">
      <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4" aria-hidden data-testid="reputation-skeleton-filters">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className={`h-[68px] ${BAR}`} />
          <div className={`h-[68px] ${BAR}`} />
        </div>
        <div className={`h-[68px] ${BAR}`} />
        <div className={`h-11 w-full ${BAR}`} />
      </div>
      <div className={`h-5 w-48 ${BAR}`} aria-hidden />
      <ul className="space-y-4" aria-hidden>
        {Array.from({ length: REPUTATION_SKELETON_CARDS }, (_, i) => (
          <li key={i} className="space-y-3 rounded-xl border bg-card p-3 sm:p-4" data-testid="reputation-skeleton-card">
            <div className="flex items-baseline justify-between gap-2">
              <div className={`h-6 w-1/2 ${BAR}`} />
              <div className={`h-4 w-20 ${BAR}`} />
            </div>
            <div className={`h-11 w-full ${BAR}`} />
            {Array.from({ length: ROWS_PER_CARD }, (_, j) => (
              <div key={j} className="space-y-2">
                <div className="flex justify-between gap-2">
                  <div className={`h-5 w-2/3 ${BAR}`} />
                  <div className={`h-5 w-16 ${BAR}`} />
                </div>
                <div className={`h-4 w-1/2 ${BAR}`} />
                <div className={`h-10 w-full ${BAR}`} />
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
