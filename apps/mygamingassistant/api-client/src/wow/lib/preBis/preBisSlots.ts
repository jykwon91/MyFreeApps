import type { PreBisChoice } from "../../types/preBis/preBisChoice";
import type { PreBisSlot } from "../../types/preBis/preBisSlot";
import type { SlotChoices } from "../../types/builds/slotChoices";
import { isPreRaidWay } from "./itemWays";

/** A way to get it before raiding. */
export function isGettable(choice: PreBisChoice): boolean {
  return choice.ways.some(isPreRaidWay);
}

/**
 * Per slot: the best item with a known pre-raid way, the next one, and what
 * was passed over above the pick. Rings and trinkets come twice; no item is
 * picked for two slots.
 */
export function preBisSlots(slots: readonly SlotChoices[], choiceOf: (itemId: number) => PreBisChoice): PreBisSlot[] {
  const taken = new Set<number>();
  return slots.flatMap(({ slotLabel, wanted, items }) => {
    const out: PreBisSlot[] = [];
    for (let n = 0; n < wanted; n += 1) {
      const fresh = items.map((i) => choiceOf(i.item.id)).filter((c) => !taken.has(c.ranked.item.id));
      const [pick = null, fallback = null] = fresh.filter(isGettable);
      const above = pick ? fresh.slice(0, fresh.indexOf(pick)) : fresh;
      if (pick) taken.add(pick.ranked.item.id);
      out.push({ label: wanted > 1 ? `${slotLabel} ${n + 1}` : slotLabel, pick, fallback, skipped: n === 0 ? above : [] });
    }
    return out;
  });
}
