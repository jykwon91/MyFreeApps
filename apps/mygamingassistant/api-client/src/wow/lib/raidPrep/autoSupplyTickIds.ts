import { heldItemIds } from "../owned/heldItemIds";
import { supplyTickId } from "./raidPrepIds";
import type { OwnedItems } from "../../types/owned/ownedItems";
import type { ConsumableRow } from "../../types/raidPrep/consumableRow";
import type { RaidPrepKey } from "../../types/raidPrep/raidPrepKey";

/** The raid's supplies already in the bags or bank, as tick ids. No amount is published per raid, so one is enough. */
export function autoSupplyTickIds(raid: RaidPrepKey, rows: readonly ConsumableRow[], owned: OwnedItems): ReadonlySet<string> {
  const held = heldItemIds(owned);
  return new Set(rows.filter(([id]) => held.has(String(id))).map(([id]) => supplyTickId(raid, id)));
}
