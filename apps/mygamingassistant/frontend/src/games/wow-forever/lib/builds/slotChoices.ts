import type { SlotChoices } from "@/games/wow-forever/types/builds/slotChoices";
import type { GearRanking } from "@/games/wow-forever/types/gearRanking";

/** Rings and trinkets are worn in pairs. */
const PAIRED_SLOTS: ReadonlySet<string> = new Set(["finger", "trinket"]);

/** Every slot that has something to wear. Two-hand and main/off hand are both listed — you choose one setup. */
export function slotChoices(ranking: GearRanking): SlotChoices[] {
  return ranking.slots
    .filter((slot) => slot.top.length > 0)
    .map(({ group, top }) => ({
      slotLabel: group.label,
      wanted: PAIRED_SLOTS.has(group.id) ? 2 : 1,
      items: top,
    }));
}
