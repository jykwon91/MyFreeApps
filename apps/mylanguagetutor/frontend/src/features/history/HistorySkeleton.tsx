import { LoadingRegion, Skeleton } from "@platform/ui";
import { LOADING_COPY } from "@mylanguagetutor/api-client/constants/loadingCopy";

const PLACEHOLDER_ROWS = 4;

/** Mirrors the history page: its heading, then one two-line row per conversation. */
export default function HistorySkeleton() {
  return (
    <LoadingRegion label={LOADING_COPY.history} className="space-y-4">
      <Skeleton className="h-8 w-2/3 max-w-sm" />
      <ul className="space-y-3">
        {Array.from({ length: PLACEHOLDER_ROWS }, (_, i) => (
          <li key={i} className="rounded-lg border p-4">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-5 w-1/2" />
          </li>
        ))}
      </ul>
    </LoadingRegion>
  );
}
