import { LoadingRegion, Skeleton } from "@platform/ui";
import { PERSON_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/personMessages";

/** Two cards shaped like a person's: name, title, note. */
export default function PeopleListSkeleton() {
  return (
    <LoadingRegion label={MESSAGES.loading}>
      <div className="space-y-2">
        {[0, 1].map((row) => (
          <div key={row} className="border rounded-lg p-3 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}
