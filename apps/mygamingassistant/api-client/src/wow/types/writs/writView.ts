import type { WritFilters } from "./writFilters";
import type { WritSort } from "./writSort";

/** Everything the writs page keeps in its link. */
export interface WritView {
  filters: WritFilters;
  sort: WritSort;
}
