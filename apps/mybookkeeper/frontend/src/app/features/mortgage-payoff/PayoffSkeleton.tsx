import { LoadingRegion, Skeleton } from "@platform/ui";
import Card from "@/shared/components/ui/Card";

/** The calculator's shape: inputs, then the result, "Which first" and "Before you pay". */
export default function PayoffSkeleton() {
  return (
    <LoadingRegion label="Loading your loans…" className="grid gap-6 lg:grid-cols-2 lg:items-start" data-testid="payoff-loading">
      <Card className="p-4 sm:p-6 space-y-4">
        {[1, 2, 3, 4, 5, 6].map((field) => (
          <div key={field} className="space-y-1">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
      </Card>
      <div className="min-w-0 space-y-6">
        <Card className="p-4 sm:p-6 space-y-3">
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-16 w-full" />
        </Card>
        <Card className="p-4 sm:p-6 space-y-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </Card>
        <Card className="p-4 sm:p-6 space-y-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
        </Card>
      </div>
    </LoadingRegion>
  );
}
