import { ownershipOf } from "../owned/ownershipOf";
import { supplyAutoPacked } from "../owned/supplyAutoPacked";
import { supplyTickId, supplyUnpackedId } from "./raidPrepIds";
import type { OwnedItems } from "../../types/owned/ownedItems";
import type { RaidPrepKey } from "../../types/raidPrep/raidPrepKey";
import type { SupplyTickState } from "../../types/raidPrep/supplyTickState";

/** One supply's tick: the player's own tick, or the bags saying so unless the player said "not packed". The row and the stage count both ask this. */
export function supplyTickState(raid: RaidPrepKey, itemId: number, owned: OwnedItems, ticked: ReadonlySet<string>): SupplyTickState {
  const manual = ticked.has(supplyTickId(raid, itemId));
  const unpacked = owned.bagsSavedAt !== null && ticked.has(supplyUnpackedId(raid, itemId, owned.bagsSavedAt));
  const auto = !unpacked && !manual && supplyAutoPacked(ownershipOf(owned, itemId), owned);
  return { checked: manual || auto, manual, auto };
}
