import { LoadingRegion, Skeleton } from "@platform/ui";
import { ONBOARDING_MESSAGES } from "@mybookkeeper/api-client/constants/onboarding";

/** The tax questions' card while it's settled whether they're still needed: title, steps, four choices, buttons. */
export default function OnboardingSkeleton() {
  return (
    <LoadingRegion label={ONBOARDING_MESSAGES.checking} className="min-h-screen flex items-center justify-center bg-muted px-4 py-8">
      <div className="bg-card border rounded-lg shadow-sm w-full max-w-lg p-6 space-y-6" data-testid="onboarding-skeleton">
        <div className="space-y-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-full" />
        </div>
        <Skeleton className="h-6 w-full" />
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
        <div className="flex justify-end">
          <Skeleton className="h-11 w-24 rounded-md" />
        </div>
      </div>
    </LoadingRegion>
  );
}
