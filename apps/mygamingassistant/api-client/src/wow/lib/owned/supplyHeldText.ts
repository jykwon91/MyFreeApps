import { OWNED_COPY } from "../../data/owned/ownedCopy";
import type { ItemOwnership } from "../../types/owned/itemOwnership";
import type { OwnedItems } from "../../types/owned/ownedItems";

/**
 * The line under a raid supply: how many are in the bags, with the bank and mail counts as "not packed",
 * or null when the bags aren't known. No raid publishes a quantity, so this says what you have, never that enough is packed.
 */
export function supplyHeldText(have: ItemOwnership, owned: Pick<OwnedItems, "state" | "bagsStale">): string | null {
  if (owned.state !== "ready") return null;
  const parts = [have.bags > 0 ? `You have ${have.bags} in your bags` : "None in your bags"];
  if (have.bank > 0) parts.push(`${have.bank} in the bank, not packed`);
  if (have.mail > 0) parts.push(`${have.mail} in the mail, not collected`);
  if (owned.bagsStale && have.bags > 0) parts.push(OWNED_COPY.staleSupplies);
  return parts.join(" · ");
}
