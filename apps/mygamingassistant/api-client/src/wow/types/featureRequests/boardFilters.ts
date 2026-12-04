import type { BoardStatusFilter } from "./boardStatusFilter";
import type { FeatureArea } from "./featureArea";
import type { FeatureSort } from "./featureSort";

/** The board's URL state (`?status=&area=&sort=&r=`). */
export interface BoardFilters {
  status: BoardStatusFilter;
  area: FeatureArea | null;
  sort: FeatureSort;
  /** A story to scroll to and highlight. */
  highlight: string | null;
}
