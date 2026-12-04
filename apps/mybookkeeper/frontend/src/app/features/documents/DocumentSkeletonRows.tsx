import { Skeleton } from "@platform/ui";
import {
  DOCUMENT_SKELETON_COLUMN_WIDTHS,
  DOCUMENT_SKELETON_ROW_COUNT,
} from "@/shared/lib/document-skeleton-columns";

/** Placeholder table rows, one cell per document column. */
export default function DocumentSkeletonRows() {
  return (
    <>
      {Array.from({ length: DOCUMENT_SKELETON_ROW_COUNT }, (_, row) => (
        <tr key={row} className="border-b" data-testid="document-skeleton-row">
          {DOCUMENT_SKELETON_COLUMN_WIDTHS.map((width, i) => (
            <td key={i} className="px-3 py-2">
              <Skeleton className={`h-3 ${width}`} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
