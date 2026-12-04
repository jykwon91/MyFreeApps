import { Fragment } from "react";
import { flexRender, type ReactTable } from "@tanstack/react-table";
import type { AppTableFeatures } from "@/shared/lib/table-features";
import type { Document } from "@mybookkeeper/api-client/types/document/document";
import { DOCUMENT_TYPE_LABELS } from "@/shared/lib/constants";
import EmptyState from "@/shared/components/ui/EmptyState";
import { DataTableHeaderCell, LoadingStatus } from "@platform/ui";
import DocumentCardSkeleton from "@/app/features/documents/DocumentCardSkeleton";
import DocumentSkeletonRows from "@/app/features/documents/DocumentSkeletonRows";
import { DOCUMENT_SKELETON_ROW_COUNT } from "@/shared/lib/document-skeleton-columns";
import { ColumnFilter } from "@/shared/components/table";
import StatusBadge from "@/app/features/documents/StatusBadge";
import DocumentRowActions from "@/app/features/documents/DocumentRowActions";
import { timeSince } from "@platform/core/utils/timeSince";
import { cn } from "@/shared/utils/cn";
import { formatCount } from "@/shared/utils/count";
import LoadMoreButton from "@/shared/components/ui/LoadMoreButton";

interface FilterOptions {
  [columnId: string]: { value: string; label: string }[];
}

export interface DocumentTableProps {
  table: ReactTable<AppTableFeatures, Document>;
  /** The rows of a new filter are on their way: the header and its filters stay up, the body waits. */
  isLoadingRows?: boolean;
  colCount: number;
  filterOptions: FilterOptions;
  onRowClick?: (doc: Document) => void;
  onDelete?: (id: string) => void;
  onToggleEscrow?: (id: string, currentValue: boolean) => void;
  onReExtract?: (id: string) => void;
  reExtractingId?: string | null;
  canWrite?: boolean;
  /** How many documents match across every page; the table holds the ones loaded so far. */
  total: number;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
}

export default function DocumentTable({
  table,
  isLoadingRows = false,
  colCount,
  filterOptions,
  onRowClick,
  onDelete,
  onToggleEscrow,
  onReExtract,
  reExtractingId,
  canWrite = true,
  total,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
}: DocumentTableProps) {
  const shown = table.getRowModel().rows.length;
  const isEmpty = !isLoadingRows && shown === 0;

  return (
    <div className="border rounded-lg overflow-hidden md:flex md:flex-col md:min-h-0 md:flex-1">
      {/* Mobile card view */}
      <div className="md:hidden divide-y">
        {isLoadingRows &&
          Array.from({ length: DOCUMENT_SKELETON_ROW_COUNT }, (_, i) => <DocumentCardSkeleton key={i} canWrite={canWrite} />)}
        {isEmpty && <EmptyState message="No documents found" />}
        {!isLoadingRows && (
          table.getRowModel().rows.map((row) => {
            const doc = row.original;
            const typeLabel = doc.document_type
              ? (DOCUMENT_TYPE_LABELS[doc.document_type] ?? doc.document_type)
              : null;
            return (
              <div key={doc.id} className="p-4 hover:bg-muted/50">
                <button
                  onClick={() => onRowClick?.(doc)}
                  className={cn(
                    "w-full text-left min-h-[44px]",
                    onRowClick && "cursor-pointer",
                  )}
                >
                  <div className="flex justify-between items-start gap-2">
                    <p className="font-medium text-sm truncate min-w-0">
                      {doc.file_name ?? "\u2014"}
                    </p>
                    <span className="text-xs px-2 py-0.5 rounded bg-muted whitespace-nowrap">
                      {doc.source === "email" ? "Email" : "Upload"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <StatusBadge status={doc.status} errorMessage={doc.error_message} />
                    {typeLabel && (
                      <span className="text-xs text-muted-foreground">{typeLabel}</span>
                    )}
                    <span className="text-xs text-muted-foreground ml-auto">
                      {timeSince(doc.created_at)}
                    </span>
                  </div>
                </button>
                {canWrite && onDelete && (
                  <div className="mt-2 flex justify-end border-t pt-2">
                    <DocumentRowActions
                      doc={doc}
                      onDelete={onDelete}
                      onToggleEscrow={onToggleEscrow}
                      onReExtract={onReExtract}
                      reExtractingId={reExtractingId}
                      canWrite={canWrite}
                      comfortable
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {isLoadingRows ? <LoadingStatus label="Loading documents…" /> : null}

      {/* Desktop table */}
      <div className="hidden md:block flex-1 overflow-auto">
        <table className="w-full text-sm min-w-[600px]">
          <thead className="bg-muted text-muted-foreground border-b sticky top-0 z-10">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => {
                  return (
                    <DataTableHeaderCell
                      key={header.id}
                      column={header.column}
                      label={header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                    >
                      {header.column.getCanFilter() && filterOptions[header.column.id] ? (
                        <ColumnFilter
                          column={header.column}
                          options={filterOptions[header.column.id]}
                        />
                      ) : null}
                    </DataTableHeaderCell>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y">
            {isLoadingRows ? <DocumentSkeletonRows /> : null}
            {!isLoadingRows && table.getRowModel().rows.map((row) => (
              <Fragment key={row.original.id}>
                <tr
                  className={`hover:bg-muted/50 transition-colors ${onRowClick ? "cursor-pointer" : ""}`}
                  onClick={() => onRowClick?.(row.original)}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-3 border-b">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              </Fragment>
            ))}
            {isEmpty && (
              <tr>
                <td colSpan={colCount}>
                  <EmptyState message="No documents found" />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t bg-muted/30 text-sm text-muted-foreground shrink-0">
        <span data-testid="documents-shown-count">
          {isLoadingRows ? null : shown === total ? formatCount(total, "document") : `${shown} of ${formatCount(total, "document")}`}
        </span>
        <LoadMoreButton hasNextPage={hasNextPage} isFetchingNextPage={isFetchingNextPage} onLoadMore={onLoadMore} />
      </div>
    </div>
  );
}
