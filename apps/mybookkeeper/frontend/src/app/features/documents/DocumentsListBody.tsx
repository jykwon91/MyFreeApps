import type { DocumentsListBodyProps } from "@/shared/types/document/documents-list-body-props";
import DocumentsSkeleton from "./DocumentsSkeleton";

/**
 * The list's skeleton on first load, nothing when it failed (ListPagesErrorAlert says so), else the table.
 * The table stays up while a filter loads, so an open column filter isn't closed under the person using it.
 */
export default function DocumentsListBody({ mode, isFiltering, canWrite, children }: DocumentsListBodyProps) {
  if (mode === "loading" && !isFiltering) return <DocumentsSkeleton canWrite={canWrite} />;
  if (mode === "error") return null;
  return <>{children}</>;
}
