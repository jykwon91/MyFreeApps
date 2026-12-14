import { bisListPhaseLabel } from "../../data/bisLists/bisListPhases";
import { BIS_SLOTS, type BisSlotId } from "../../data/bisLists/bisSlots";
import { findClass, findSpec } from "../../data/classes";
import type { BisList } from "../../types/bisLists/bisList";
import type { BisListProgress } from "../../types/bisLists/bisListProgress";
import type { SharedBisList } from "../../types/bisLists/sharedBisList";

/** "Affliction Warlock · Pre-raid". */
export function bisListSubtitle(list: Pick<SharedBisList, "classId" | "specId" | "phase">): string {
  const cls = findClass(list.classId)?.name ?? list.classId;
  const spec = findSpec(list.classId, list.specId)?.name;
  return `${spec ? `${spec} ${cls}` : cls} · ${bisListPhaseLabel(list.phase)}`;
}

/** A new list's name when none is typed: "Affliction Warlock Pre-raid". */
export function suggestedBisListName(list: Pick<SharedBisList, "classId" | "specId" | "phase">): string {
  return bisListSubtitle(list).replace(" · ", " ");
}

/** Filled rows, and how many the player has ticked "I have it" or whose item is worn or carried (`held`: item ids). */
export function bisListProgress(list: BisList, held: ReadonlySet<string> = new Set()): BisListProgress {
  const slots = Object.entries(list.items);
  const filled = slots.length;
  const obtained = slots.filter(([slot, id]) => list.obtained.includes(slot as BisSlotId) || held.has(String(id))).length;
  return { filled, obtained };
}

/** "Main hand and Off hand", in character-sheet order. */
export function bisSlotLabels(slots: readonly BisSlotId[]): string {
  return BIS_SLOTS.filter((s) => slots.includes(s.id))
    .map((s) => s.label)
    .join(" and ");
}

/** "1 item in the link was left out" / "3 items in the link were left out". */
export function droppedItemsText(count: number): string {
  if (count === 1) return "1 item in the link was left out";
  return `${count} items in the link were left out`;
}
