import { LoadingRegion, Skeleton } from "@platform/ui";
import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";

/** The filter chips, then rows shaped like a person's: name, company line, status. */
export default function PeoplePageSkeleton() {
  return (
    <LoadingRegion label={MESSAGES.loading} className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2, 3, 4, 5, 6].map((chip) => (
          <Skeleton key={chip} className="h-11 w-28 rounded-full" />
        ))}
      </div>
      <div className="space-y-2">
        {[0, 1, 2].map((row) => (
          <div key={row} className="border rounded-lg p-3 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
            <Skeleton className="h-11 w-48" />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}
