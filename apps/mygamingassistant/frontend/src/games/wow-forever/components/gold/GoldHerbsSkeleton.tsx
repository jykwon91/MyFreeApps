const ROWS = 3;

/** Placeholder for the herb ranking: the same card shape as `GoldHerbRow`. */
export default function GoldHerbsSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading the best herbs for gold" data-testid="gold-herbs-skeleton">
      {Array.from({ length: ROWS }, (_, i) => (
        <div key={i} className="rounded-xl border bg-card p-4 space-y-2">
          <div className="h-5 w-40 rounded bg-muted animate-pulse" aria-hidden />
          <div className="h-4 w-64 max-w-full rounded bg-muted animate-pulse" aria-hidden />
          <div className="h-4 w-48 max-w-full rounded bg-muted animate-pulse" aria-hidden />
        </div>
      ))}
    </div>
  );
}
