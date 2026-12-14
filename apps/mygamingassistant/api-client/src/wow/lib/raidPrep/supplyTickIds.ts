import { supplyTickState } from "./supplyTickState";
import { supplyTickId } from "./raidPrepIds";
import type { OwnedItems } from "../../types/owned/ownedItems";
import type { ConsumableRow } from "../../types/raidPrep/consumableRow";
import type { RaidPrepKey } from "../../types/raidPrep/raidPrepKey";

/** Tick ids of the supplies that count as ticked, by the player or by the bags. */
export function supplyTickIds(raid: RaidPrepKey, rows: readonly ConsumableRow[], owned: OwnedItems, ticked: ReadonlySet<string>): ReadonlySet<string> {
  return new Set(rows.filter(([id]) => supplyTickState(raid, id, owned, ticked).checked).map(([id]) => supplyTickId(raid, id)));
}
