import { LoadingRegion, Skeleton } from "@platform/ui";
import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";

export interface PlaidAccountMatchSkeletonProps {
  count: number;
}

/** Same shape as the loaded rows: a bank account's name above its account and filing choices. */
export default function PlaidAccountMatchSkeleton({ count }: PlaidAccountMatchSkeletonProps) {
  return (
    <LoadingRegion label={MSG.matchAccountsLoading} className="space-y-3" data-testid="plaid-match-skeleton">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="border rounded-lg px-4 py-3 space-y-3" data-testid="plaid-match-skeleton-row">
          <Skeleton className="h-4 w-1/2" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        </div>
      ))}
    </LoadingRegion>
  );
}
