import { Skeleton } from "@platform/ui";

interface EntryRowsSkeletonProps {
  rows: number;
}

/** Placeholder rows shaped like EntryRow: two lines of text over a chip. */
export default function EntryRowsSkeleton({ rows }: EntryRowsSkeletonProps) {
  return (
    <ul aria-hidden>
      {Array.from({ length: rows }, (_, index) => (
        <li key={index} className="space-y-2 border-b py-3 last:border-b-0" data-testid="entry-row-skeleton">
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-11 w-28 rounded-full" />
        </li>
      ))}
    </ul>
  );
}
