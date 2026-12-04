import { CRATE_TIERS } from "../../data/professions/crates/crateTiers";
import { filterCrateRows } from "./filterCrateRows";
import { countByTier } from "../professionTiers/countByTier";
import type { CrateFilters } from "../../types/crates/crateFilters";
import type { CrateRow } from "../../types/crates/crateRow";
import type { CrateTier } from "../../types/crates/crateTier";
import type { TierCounts } from "../../types/professionTiers/tierCounts";

/** How many crates each tier would show with the other filters applied (the tier filter itself ignored). */
export function crateTierCounts(rows: readonly CrateRow[], filters: CrateFilters): TierCounts<CrateTier> {
  return countByTier(filterCrateRows(rows, { ...filters, tier: null }), CRATE_TIERS, (row) => row.crate.tier);
}
