const PLACEHOLDER_ROWS = 2;
// Scope, Reclassify, Sync, Delete.
const ROW_ACTIONS = 4;

/** The Sources list while it loads: one bordered card per row, like SourceRow. */
export function SourcesListSkeleton() {
  return (
    <div className="space-y-3" data-testid="sources-skeleton" aria-hidden>
      {Array.from({ length: PLACEHOLDER_ROWS }, (_, i) => (
        <div key={i} className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-lg border p-4">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div className="w-5 h-5 rounded bg-muted animate-pulse shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-3/4 rounded bg-muted animate-pulse" />
              <div className="h-3 w-1/2 rounded bg-muted animate-pulse" />
            </div>
          </div>
          <div className="flex gap-2">
            {Array.from({ length: ROW_ACTIONS }, (_, b) => (
              <div key={b} className="h-11 sm:h-8 w-20 rounded bg-muted animate-pulse" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
