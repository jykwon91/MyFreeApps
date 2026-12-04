import { LoadingRegion, Skeleton } from "@platform/ui";
import DocumentCardSkeleton from "@/app/features/documents/DocumentCardSkeleton";
import DocumentSkeletonRows from "@/app/features/documents/DocumentSkeletonRows";
import { DOCUMENT_SKELETON_COLUMN_WIDTHS, DOCUMENT_SKELETON_ROW_COUNT } from "@/shared/lib/document-skeleton-columns";

// Mirrors DocumentTable: phone cards below md, the 7-column table from md up,
// and the footer (count and Load more) under both.

interface DocumentsSkeletonProps {
  canWrite: boolean;
}

export default function DocumentsSkeleton({ canWrite }: DocumentsSkeletonProps) {
  return (
    <LoadingRegion label="Loading documents…" className="border rounded-lg overflow-hidden md:flex md:flex-col md:min-h-0 md:flex-1">
      <div className="md:hidden divide-y">
        {Array.from({ length: DOCUMENT_SKELETON_ROW_COUNT }, (_, i) => (
          <DocumentCardSkeleton key={i} canWrite={canWrite} />
        ))}
      </div>
      <div className="hidden md:block flex-1 overflow-auto">
        <table className="w-full text-sm min-w-[600px]">
          <thead className="text-left text-xs text-muted-foreground border-b bg-background">
            <tr>
              {DOCUMENT_SKELETON_COLUMN_WIDTHS.map((width, i) => (
                <th key={i} className="px-3 py-2">
                  <Skeleton className={`h-3 ${width}`} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <DocumentSkeletonRows />
          </tbody>
        </table>
      </div>
      <div
        className="flex items-center justify-between px-4 py-3 border-t bg-muted/30 shrink-0"
        data-testid="documents-skeleton-footer"
      >
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-5 w-40" />
      </div>
    </LoadingRegion>
  );
}
