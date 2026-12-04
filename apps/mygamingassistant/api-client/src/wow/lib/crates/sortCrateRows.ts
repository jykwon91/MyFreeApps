import { CRATE_TIERS } from "../../data/professions/crates/crateTiers";
import { sortProfessionRows } from "../professionTiers/sortProfessionRows";
import type { CrateRow } from "../../types/crates/crateRow";
import type { CrateSort } from "../../types/crates/crateSort";
import type { CrateSortKey } from "../../types/crates/crateSortKey";

function valueOf(row: CrateRow, key: CrateSortKey): number | string | null {
  if (key === "name") return row.crate.name;
  if (key === "tier") return CRATE_TIERS.indexOf(row.crate.tier);
  if (key === "cratePrice") return row.cratePrice;
  if (key === "bundleCost") return row.bundleCost;
  if (key === "reward") return row.reward;
  if (key === "perReward") return row.costPerReward;
  return row.total;
}

/** A new array in the chosen order. Unknown prices come last in both directions; ties fall back to the crate name. */
export function sortCrateRows(rows: readonly CrateRow[], sort: CrateSort): CrateRow[] {
  return sortProfessionRows(
    rows,
    sort.direction,
    (row) => valueOf(row, sort.key),
    (a, b) => a.crate.name.localeCompare(b.crate.name) || a.crate.id - b.crate.id,
  );
}
