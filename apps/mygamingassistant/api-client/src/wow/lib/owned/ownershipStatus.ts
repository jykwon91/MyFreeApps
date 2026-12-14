import { ownershipOf } from "./ownershipOf";
import type { OwnedItems } from "../../types/owned/ownedItems";
import type { OwnershipStatus } from "../../types/owned/ownershipStatus";

/** Equipped beats carried. "Missing" only when the bags were read: without them an unworn item is `unknown`, never a guess. */
export function ownershipStatus(owned: OwnedItems, itemId: number | string): OwnershipStatus {
  const have = ownershipOf(owned, itemId);
  if (have.equipped) return "equipped";
  if (have.bags + have.bank > 0) return "carried";
  return owned.state === "ready" ? "missing" : "unknown";
}
