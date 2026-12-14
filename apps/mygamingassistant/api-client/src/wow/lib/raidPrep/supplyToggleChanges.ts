import { ownershipOf } from "../owned/ownershipOf";
import { supplyAutoPacked } from "../owned/supplyAutoPacked";
import { olderUnpackedIds } from "./olderUnpackedIds";
import { supplyTickState } from "./supplyTickState";
import { supplyTickId, supplyUnpackedId } from "./raidPrepIds";
import type { OwnedItems } from "../../types/owned/ownedItems";
import type { RaidPrepKey } from "../../types/raidPrep/raidPrepKey";
import type { SupplyTickChanges } from "../../types/raidPrep/supplyTickChanges";

/** What to save to flip one supply: unticking one the bags ticked records "not packed" (for this reading); ticking one clears that. */
export function supplyToggleChanges(raid: RaidPrepKey, itemId: number, owned: OwnedItems, ticked: ReadonlySet<string>): SupplyTickChanges {
  const changes: SupplyTickChanges = { on: [], off: [] };
  const { bagsSavedAt } = owned;
  const unpacked = bagsSavedAt === null ? null : supplyUnpackedId(raid, itemId, bagsSavedAt);
  const inBags = supplyAutoPacked(ownershipOf(owned, itemId), owned);
  if (bagsSavedAt !== null) changes.off.push(...olderUnpackedIds(raid, itemId, bagsSavedAt, ticked));
  if (supplyTickState(raid, itemId, owned, ticked).checked) {
    changes.off.push(supplyTickId(raid, itemId));
    if (inBags && unpacked) changes.on.push(unpacked);
    return changes;
  }
  if (unpacked && ticked.has(unpacked)) changes.off.push(unpacked);
  if (!inBags) changes.on.push(supplyTickId(raid, itemId));
  return changes;
}
