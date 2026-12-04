import { formatCount } from "../character/formatCount";
import { FILTER_SHEET_COPY } from "../../data/auctionHouse/auctionFilterLabels";

/** "Apply · 12 items" with the live match count, or plain "Apply" while it's unknown. */
export function filterSheetApplyLabel(resultCount: number | null): string {
  if (resultCount === null) return FILTER_SHEET_COPY.apply;
  return `${FILTER_SHEET_COPY.apply} · ${formatCount(resultCount, "item", "items")}`;
}
