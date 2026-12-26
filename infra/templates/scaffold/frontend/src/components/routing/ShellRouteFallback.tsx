import { LoadingRegion, Skeleton } from "@platform/ui";

const BLOCK_COUNT = 3;

/** Chunk-loading placeholder inside the signed-in shell: a page heading over a few content blocks. Reshape it to your pages' common layout. */
export default function ShellRouteFallback() {
  return (
    <LoadingRegion label="Loading" className="p-6 max-w-2xl space-y-4">
      <Skeleton className="h-8 w-1/3" />
      {Array.from({ length: BLOCK_COUNT }, (_, i) => (
        <Skeleton key={i} className="h-24 w-full" />
      ))}
    </LoadingRegion>
  );
}
