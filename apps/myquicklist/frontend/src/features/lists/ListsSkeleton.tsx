import { LoadingRegion, Skeleton } from "@platform/ui";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import EntryRowsSkeleton from "@/features/entries/EntryRowsSkeleton";
import { SKELETON_ROW_COUNT, SKELETON_TAB_COUNT, TAB_STRIP_CLASS } from "@/constants/listTabs";

/** The Lists screen before its lists load: a strip of tab pills over rows shaped like notes. */
export default function ListsSkeleton() {
  return (
    <LoadingRegion label={LISTS_COPY.loading} className="space-y-2">
      <div className={TAB_STRIP_CLASS} data-testid="lists-skeleton-tabs">
        {Array.from({ length: SKELETON_TAB_COUNT }, (_, index) => (
          <Skeleton key={index} className="h-11 w-28 shrink-0 rounded-full" testId="lists-skeleton-tab" />
        ))}
      </div>
      <EntryRowsSkeleton rows={SKELETON_ROW_COUNT} />
    </LoadingRegion>
  );
}
