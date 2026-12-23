import { LoadingRegion, Skeleton } from "@platform/ui";

const FIELD_COUNT = 2;

/** Chunk-loading placeholder for the sign-in / account pages: a heading, form fields and a submit button. */
export default function StandaloneRouteFallback() {
  return (
    <LoadingRegion label="Loading" className="mx-auto w-full max-w-md space-y-4 p-6">
      <Skeleton className="h-8 w-2/3" />
      {Array.from({ length: FIELD_COUNT }, (_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
      <Skeleton className="h-11 w-full" />
    </LoadingRegion>
  );
}
