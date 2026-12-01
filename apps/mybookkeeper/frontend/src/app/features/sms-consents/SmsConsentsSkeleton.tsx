import { LoadingRegion, Skeleton } from "@platform/ui";

const PLACEHOLDER_CARDS = 3;

/** Mirrors SmsConsentCard: name and number on the left, the badge on the right, the time below. */
export default function SmsConsentsSkeleton() {
  return (
    <LoadingRegion label="Loading text sign-ups…" className="space-y-3" data-testid="sms-consents-skeleton">
      {Array.from({ length: PLACEHOLDER_CARDS }, (_, index) => (
        <div key={index} className="rounded-lg border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-28" />
            </div>
            <Skeleton className="h-5 w-24" />
          </div>
          <Skeleton className="mt-3 h-3 w-48" />
        </div>
      ))}
    </LoadingRegion>
  );
}
