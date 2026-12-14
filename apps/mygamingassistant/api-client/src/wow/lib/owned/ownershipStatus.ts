import { ownershipOf } from "./ownershipOf";
import type { OwnedItems } from "../../types/owned/ownedItems";
import type { OwnershipStatus } from "../../types/owned/ownershipStatus";

/**
 * Equipped beats carried beats mail. "Missing" only when both the bags were read and the worn gear loaded:
 * a worn item can't be told from a missing one before Blizzard answers, so that case is `unknown`, never a guess.
 */
export function ownershipStatus(owned: OwnedItems, itemId: number | string): OwnershipStatus {
  const have = ownershipOf(owned, itemId);
  if (have.equipped) return "equipped";
  if (have.bags + have.bank > 0) return "carried";
  if (have.mail > 0) return "mail";
  return owned.state === "ready" && owned.wornKnown ? "missing" : "unknown";
}
