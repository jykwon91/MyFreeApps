import { crateSearchHaystacks } from "./crateSearchHaystacks";
import { matchesSearch } from "../professionTiers/matchesSearch";
import type { CrateFilters } from "../../types/crates/crateFilters";
import type { CrateRow } from "../../types/crates/crateRow";

/** The rows that pass every filter that is set. */
export function filterCrateRows(rows: readonly CrateRow[], filters: CrateFilters): CrateRow[] {
  return rows.filter(
    (row) => (filters.tier === null || row.crate.tier === filters.tier) && matchesSearch(crateSearchHaystacks(row), filters.query),
  );
}
