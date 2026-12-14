import type { ItemOwnership } from "../../types/owned/itemOwnership";

/** The line under a raid supply: how many are packed, or null when the bags aren't known and none is carried. Pure. */
export function supplyHeldText(have: ItemOwnership, bagsKnown: boolean): string | null {
  const carried = have.bags + have.bank;
  if (carried === 0 && !bagsKnown) return null;
  const split = have.bags > 0 && have.bank > 0 ? ` (${have.bags} in your bags, ${have.bank} in the bank)` : "";
  const head = carried > 0 ? `Packed automatically: ${carried} in your bags or bank${split}` : "None in your bags or bank";
  const mail = have.mail > 0 ? ` · ${have.mail} in the mail, not collected` : "";
  return `${head}${mail}`;
}
