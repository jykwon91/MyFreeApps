import { LoadingRegion, Skeleton } from "@platform/ui";
import { LOADING_COPY } from "@mylanguagetutor/api-client/constants/loadingCopy";

/** Mirrors a past conversation: the back link, a heading and date, then a learner bubble and a tutor bubble. */
export default function ConversationSkeleton() {
  return (
    <LoadingRegion label={LOADING_COPY.conversation} className="space-y-4">
      <Skeleton className="h-6 w-40" />
      <div className="space-y-1">
        <Skeleton className="h-8 w-2/3 max-w-sm" />
        <Skeleton className="h-5 w-1/2 max-w-xs" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-10 w-1/2" />
      </div>
      <div className="flex justify-start">
        <Skeleton className="h-16 w-2/3" />
      </div>
    </LoadingRegion>
  );
}
