/** The plan's picks, each against the worn piece it would replace. Pure. */
import { GEAR_SLOT_GROUPS } from "../../data/gear/gearSlotGroups";
import { groupSkipped, wornIn } from "../advisor/wornGear";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import { characterSkills, lacksProfession } from "../professions/skillRequirement";
import type { WornPiece } from "../../types/advisor/wornPiece";
import type { PreBisChoice } from "../../types/preBis/preBisChoice";
import type { PreBisSlot } from "../../types/preBis/preBisSlot";
import type { GearSlotGroup } from "../../types/gearSlotGroup";

export type PickInput = Pick<AdvisorInput, "character" | "items" | "score" | "gear" | "plan" | "weights">;

function groupOf(slotLabel: string): GearSlotGroup | undefined {
  const label = slotLabel.replace(/ [12]$/, "");
  return GEAR_SLOT_GROUPS.find((g) => g.label === label);
}

/** Rings and trinkets: the best pick goes against the weaker one, the next against the other. */
export function pickTargets(input: PickInput): { slot: PreBisSlot; pick: PreBisChoice; over: WornPiece }[] {
  const seen = new Map<string, number>();
  return input.plan.slots.flatMap((slot) => {
    const group = groupOf(slot.label);
    const { pick } = slot;
    if (!group || !pick || groupSkipped(input, group.id, pick.ranked.item)) return [];
    // Not theirs to get without the profession (their skill in it can still be raised).
    if (lacksProfession(input.gear.facts.get(pick.ranked.item.id)?.requires, characterSkills(input.character))) return [];
    const worn = wornIn(input, group.id);
    // Already wearing this pick (in either ring or trinket slot): nothing to do.
    if (worn.some((w) => w.worn?.item_id === pick.ranked.item.id)) return [];
    const index = seen.get(group.id) ?? 0;
    seen.set(group.id, index + 1);
    const over = worn[index];
    return over ? [{ slot, pick, over }] : [];
  });
}
