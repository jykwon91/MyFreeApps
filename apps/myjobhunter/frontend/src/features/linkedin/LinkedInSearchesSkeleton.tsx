import { LoadingRegion, Skeleton } from "@platform/ui";
import { LINKEDIN_SEARCH_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInSearchMessages";

/** Four rows shaped like a search's: label, words, button. */
export default function LinkedInSearchesSkeleton() {
  return (
    <LoadingRegion label={MESSAGES.loading}>
      <div className="space-y-3">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="space-y-1">
            <Skeleton className="h-4 w-32" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-11 flex-1" />
              <Skeleton className="h-11 w-20" />
            </div>
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}
