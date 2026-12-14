import type { OwnedItems } from "../../types/owned/ownedItems";

/** Ids of the items worn or in the bags or bank. */
export function heldItemIds(owned: OwnedItems): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const [id, have] of owned.items) if (have.equipped || have.bags + have.bank > 0) ids.add(id);
  return ids;
}
