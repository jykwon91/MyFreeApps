import type { PreBisSlot } from "../../types/preBis/preBisSlot";

/**
 * A quest that offers a choice gives one of its rewards: for each pick, the other picks that are
 * choices of the same quest. `choices` is quest id -> the item ids to choose between.
 */
export function preBisRewardClashes(slots: readonly PreBisSlot[], choices: ReadonlyMap<number, readonly number[]>): ReadonlyMap<number, string[]> {
  const picks = slots.flatMap((s) => (s.pick ? [s.pick] : []));
  const clashes = new Map<number, string[]>();
  for (const [questId, ids] of choices) {
    const taken = picks.filter((c) => ids.includes(c.ranked.item.id) && c.ways.some((w) => w.kind === "quest" && w.questId === questId));
    if (taken.length < 2) continue;
    for (const c of taken) {
      clashes.set(c.ranked.item.id, taken.filter((other) => other !== c).map((other) => other.ranked.item.name));
    }
  }
  return clashes;
}
