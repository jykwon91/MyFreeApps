import { ownershipOf } from "../owned/ownershipOf";
import { supplyAutoPacked } from "../owned/supplyAutoPacked";
import { supplyTickId, supplyUnpackedId } from "./raidPrepIds";
import type { OwnedItems } from "../../types/owned/ownedItems";
import type { ConsumableRow } from "../../types/raidPrep/consumableRow";
import type { RaidPrepKey } from "../../types/raidPrep/raidPrepKey";
import type { SupplyTickChanges } from "../../types/raidPrep/supplyTickChanges";

/** "Untick all for the next raid": clears the player's ticks, and marks what the bags ticked as not packed until a newer file is read. */
export function supplyResetChanges(raid: RaidPrepKey, rows: readonly ConsumableRow[], owned: OwnedItems): SupplyTickChanges {
  const off = rows.map(([id]) => supplyTickId(raid, id));
  const on =
    owned.bagsSavedAt === null
      ? []
      : rows.filter(([id]) => supplyAutoPacked(ownershipOf(owned, id), owned)).map(([id]) => supplyUnpackedId(raid, id, owned.bagsSavedAt as number));
  return { on, off };
}
