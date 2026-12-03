import { Skeleton } from "@platform/ui";

/** Mirrors the linked form: the number field, the box with its disclosure, and the button. */
export default function SmsSignupFormSkeleton() {
  return (
    <div className="space-y-4" data-testid="sms-signup-form-skeleton">
      <div className="space-y-1">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-11 w-full" />
      </div>
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-11 w-full" />
    </div>
  );
}
