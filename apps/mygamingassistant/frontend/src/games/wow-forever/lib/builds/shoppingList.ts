import { isUngettable } from "@/games/wow-forever/lib/builds/isUngettable";
import type { PassedOver } from "@/games/wow-forever/types/builds/passedOver";
import type { PlacedChoice } from "@/games/wow-forever/types/builds/placedChoice";
import type { PlacedPick } from "@/games/wow-forever/types/builds/placedPick";
import type { PlacedSlot } from "@/games/wow-forever/types/builds/placedSlot";

/** The best item ranked above `choice` that can't be got and hasn't been mentioned yet. */
function skippedAbove(ranked: readonly PlacedChoice[], choice: PlacedChoice, mentioned: Set<number>): PassedOver | null {
  for (const other of ranked.slice(0, ranked.indexOf(choice))) {
    const { kind } = other.where;
    if (!isUngettable(kind) || mentioned.has(other.item.id)) continue;
    mentioned.add(other.item.id);
    return { name: other.item.name, why: kind };
  }
  return null;
}

/**
 * What to go and get: per slot, the best items there's a known way to get. A
 * slot with none shows its top item anyway, saying so. Each item once.
 */
export function shoppingList(slots: readonly PlacedSlot[]): PlacedPick[] {
  const listed = new Set<number>();
  const mentioned = new Set<number>();
  const picks: PlacedPick[] = [];
  for (const { slotLabel, wanted, choices } of slots) {
    const fresh = choices.filter((c) => !listed.has(c.item.id));
    const gettable = fresh.filter((c) => !isUngettable(c.where.kind));
    for (const choice of (gettable.length > 0 ? gettable : fresh.slice(0, 1)).slice(0, wanted)) {
      listed.add(choice.item.id);
      picks.push({ ...choice, slotLabel, passedOver: skippedAbove(fresh, choice, mentioned) });
    }
  }
  return picks;
}
