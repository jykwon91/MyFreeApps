import { LoadingRegion, Skeleton } from "@platform/ui";

const STAT_CARD_COUNT = 3;
const TABLE_ROW_COUNT = 5;

/** Chunk-loading placeholder for a page inside the signed-in shell or the admin layout: a heading, stat cards and a table, the shape most pages open with. */
export default function ShellRouteFallback() {
  return (
    <LoadingRegion label="Loading page…" className="space-y-6 p-4 sm:p-8" data-testid="shell-route-fallback">
      <div>
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-56 mt-1" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {Array.from({ length: STAT_CARD_COUNT }, (_, i) => (
          <div key={i} className="border rounded-lg p-6 space-y-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-7 w-32" />
          </div>
        ))}
      </div>
      <div className="border rounded-lg overflow-hidden">
        <div className="px-4 py-3 bg-muted">
          <Skeleton className="h-4 w-32" />
        </div>
        {Array.from({ length: TABLE_ROW_COUNT }, (_, i) => (
          <div key={i} className="px-4 py-3 border-t flex items-center gap-4">
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}
