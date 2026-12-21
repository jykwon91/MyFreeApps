import { LoadingRegion } from "@platform/ui";
/**
 * Skeleton loader for the PendingReceipts page.
 * Mirrors the loaded page structure: a section header, the automatic-sending card and a card with rows.
 */
export default function PendingReceiptsSkeleton() {
  return (
    <LoadingRegion label="Loading pending receipts…" className="p-4 sm:p-8 space-y-6">
      {/* Section header skeleton */}
      <div className="space-y-2">
        <div className="h-6 w-40 bg-muted animate-pulse rounded" />
        <div className="h-4 w-64 bg-muted animate-pulse rounded" />
      </div>

      {/* Automatic-sending card skeleton */}
      <div data-testid="receipt-auto-send-card-skeleton" className="bg-card border rounded-lg p-4 flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0 space-y-2">
          <div className="h-4 w-48 max-w-full bg-muted animate-pulse rounded" />
          <div className="h-3 w-full max-w-md bg-muted animate-pulse rounded" />
        </div>
        <div className="h-6 w-11 shrink-0 bg-muted animate-pulse rounded-full" />
      </div>

      {/* Receipt rows skeleton */}
      <div className="bg-card border rounded-lg p-4 divide-y">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 py-3"
            data-testid="pending-receipt-row-skeleton"
          >
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="h-4 w-36 max-w-full bg-muted animate-pulse rounded" />
              <div className="h-3 w-48 max-w-full bg-muted animate-pulse rounded" />
              <div className="h-3 w-28 max-w-full bg-muted animate-pulse rounded" />
            </div>
            <div className="flex gap-2 shrink-0">
              <div className="h-8 w-16 bg-muted animate-pulse rounded" />
              <div className="h-8 w-28 bg-muted animate-pulse rounded" />
            </div>
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}
