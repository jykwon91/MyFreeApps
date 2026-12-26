import { LoadingRegion, Skeleton } from "@platform/ui";

/** Chunk-loading placeholder inside the signed-in shell: a page heading and a few content blocks, in the same padding the pages use. */
export default function ShellRouteFallback() {
  return (
    <LoadingRegion label="Loading page…" className="p-4 sm:p-8 space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </LoadingRegion>
  );
}
