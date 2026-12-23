import { heldItemIds } from "../owned/heldItemIds";
import type { ClientItem } from "../../types/clientItem";
import type { OwnedItems } from "../../types/owned/ownedItems";
import type { PreBisPlan } from "../../types/preBis/preBisPlan";

export interface MissingPick {
  label: string;
  item: ClientItem;
}

/** The pre-raid best-in-slot picks still missing: not ticked on the Pre-raid BiS page, and not worn or carried. */
export function missingPicks(plan: PreBisPlan, ticked: ReadonlySet<string>, owned: OwnedItems): readonly MissingPick[] {
  const held = heldItemIds(owned);
  return plan.slots.flatMap((slot) => {
    const item = slot.pick?.ranked.item;
    return item && !ticked.has(String(item.id)) && !held.has(String(item.id)) ? [{ label: slot.label, item }] : [];
  });
}
