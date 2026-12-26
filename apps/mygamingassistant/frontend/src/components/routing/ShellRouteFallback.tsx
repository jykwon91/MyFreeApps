/**
 * Chunk-loading placeholder inside the app shell for a core page. Same box and
 * heading-plus-cards shape as GameGrid's and MapGrid's own loading state, so the
 * handoff from this to the page's skeleton doesn't jump. Map and lineup pages pass
 * their own skeleton instead (MapPageSkeleton, LineupDetailSkeleton).
 */
export default function ShellRouteFallback() {
  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-4xl" role="status" aria-busy="true" aria-label="Loading page">
      <div className="h-8 w-48 rounded bg-muted animate-pulse" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[1, 2].map((i) => (
          <div key={i} className="h-32 rounded-xl bg-muted animate-pulse" aria-hidden />
        ))}
      </div>
    </div>
  );
}
