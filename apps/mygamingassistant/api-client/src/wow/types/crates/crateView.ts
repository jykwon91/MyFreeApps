import type { CrateFilters } from "./crateFilters";
import type { CrateSort } from "./crateSort";

/** Everything the crates page keeps in its link. */
export interface CrateView {
  filters: CrateFilters;
  sort: CrateSort;
}
