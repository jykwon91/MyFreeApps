import type { ItemOwnership } from "../../types/owned/itemOwnership";
import type { OwnedItems } from "../../types/owned/ownedItems";

/**
 * A supply counts as in hand when it is in the bags (the bank isn't carried into the raid) and the reading
 * is current: an old file may list consumables already used.
 */
export function supplyAutoPacked(have: ItemOwnership, owned: Pick<OwnedItems, "state" | "bagsStale">): boolean {
  return owned.state === "ready" && !owned.bagsStale && have.bags > 0;
}
