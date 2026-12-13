/** Mirrors the loaded page: the summary card, then stages. */
export default function RaidPrepSkeleton() {
  return (
    <div className="space-y-6" data-testid="raid-prep-skeleton" aria-busy="true" aria-label="Loading raid preparation">
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
      {[1, 2, 3].map((n) => (
        <div key={n} className="space-y-3">
          <div className="h-6 w-40 animate-pulse rounded bg-muted" />
          <div className="h-32 animate-pulse rounded-xl bg-muted" />
        </div>
      ))}
    </div>
  );
}
