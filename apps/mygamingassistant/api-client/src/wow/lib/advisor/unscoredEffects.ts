/** The items whose Use, proc or scripted effects the score can't count, for one class. Pure. */
import { COUNTED_EFFECT_PREFIXES, VALUELESS_EFFECT_STATS } from "../../data/advisor/advisorConfig";
import type { WowClassId } from "../../data/classes";
import type { ItemEffectEntry } from "../../types/lootAddon/itemEffectEntry";

export function unscoredEffects(effects: Readonly<Record<string, readonly ItemEffectEntry[]>>, classId: WowClassId): ReadonlySet<number> {
  const unscored = (entry: ItemEffectEntry) =>
    !entry.pvp &&
    (entry.class === undefined || entry.class === classId) &&
    !VALUELESS_EFFECT_STATS.has(entry.stat) &&
    !COUNTED_EFFECT_PREFIXES.some((prefix) => entry.note.startsWith(prefix));
  return new Set(Object.entries(effects).flatMap(([id, entries]) => (entries.some(unscored) ? [Number(id)] : [])));
}
