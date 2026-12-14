import { OWNED_COPY } from "../../data/owned/ownedCopy";
import type { ItemOwnership } from "../../types/owned/itemOwnership";
import type { OwnedItems } from "../../types/owned/ownedItems";

/**
 * The line under a raid supply: how many are in the bags, with the bank and mail counts as "not packed",
 * or null when the bags aren't known. No raid publishes a quantity, so this says what you have, never that enough is packed.
 */
export function supplyHeldText(have: ItemOwnership, owned: Pick<OwnedItems, "state" | "bagsStale">): string | null {
  if (owned.state !== "ready") return null;
  const parts = [have.bags > 0 ? OWNED_COPY.inBags(have.bags) : OWNED_COPY.noneInBags];
  if (have.bank > 0) parts.push(OWNED_COPY.inBank(have.bank));
  if (have.mail > 0) parts.push(OWNED_COPY.inMail(have.mail));
  if (owned.bagsStale && have.bags > 0) parts.push(OWNED_COPY.staleSupplies);
  return parts.join(" · ");
}
