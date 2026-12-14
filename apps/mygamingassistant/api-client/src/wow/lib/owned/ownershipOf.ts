import { NO_OWNERSHIP } from "./noOwnership";
import type { ItemOwnership } from "../../types/owned/itemOwnership";
import type { OwnedItems } from "../../types/owned/ownedItems";

/** What the character has of one item (all zero when nothing says they have it). */
export function ownershipOf(owned: OwnedItems, itemId: number | string): ItemOwnership {
  return owned.items.get(String(itemId)) ?? NO_OWNERSHIP;
}
