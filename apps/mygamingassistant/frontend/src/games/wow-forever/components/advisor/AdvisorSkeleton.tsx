import { Skeleton } from "@platform/ui";

/** Mirrors the loaded page: the freshness panel, then a group heading and its cards. */
export default function AdvisorSkeleton() {
  return (
    <div data-testid="advisor-skeleton" className="space-y-6" aria-busy="true">
      <div className="rounded-xl border bg-card p-4 space-y-2">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-1/2" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-6 w-40" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-xl border bg-card p-4 space-y-3">
            <div className="flex items-start gap-3">
              <Skeleton className="h-10 w-10 shrink-0" />
              <Skeleton className="h-5 w-3/4" />
            </div>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-28 w-full max-w-md" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-11 w-48" />
          </div>
        ))}
      </div>
    </div>
  );
}
