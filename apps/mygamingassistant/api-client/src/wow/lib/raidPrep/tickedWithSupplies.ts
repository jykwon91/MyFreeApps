import { supplyTickIds } from "./supplyTickIds";
import type { OwnedItems } from "../../types/owned/ownedItems";
import type { ConsumableRow } from "../../types/raidPrep/consumableRow";
import type { RaidPrepKey } from "../../types/raidPrep/raidPrepKey";

/** The raid's saved ticks plus the supplies the bags tick: what the stage counts are worked out from. */
export function tickedWithSupplies(raid: RaidPrepKey, rows: readonly ConsumableRow[], owned: OwnedItems, ticked: ReadonlySet<string>): ReadonlySet<string> {
  return new Set([...ticked, ...supplyTickIds(raid, rows, owned, ticked)]);
}
