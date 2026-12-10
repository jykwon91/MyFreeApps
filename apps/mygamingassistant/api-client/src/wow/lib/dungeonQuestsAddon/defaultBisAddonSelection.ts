import { DEFAULT_BIS_ADDON_PHASES } from "../../data/dungeonQuestsAddon/bisAddonConfig";
import type { BisList } from "../../types/bisLists/bisList";
import type { PackedBisLists } from "../../types/dungeonQuestsAddon/packedBisLists";

/** Lists with no item in them have nothing to mark in game. */
export function hasBisItems(list: BisList): boolean {
  return Object.keys(list.items).length > 0;
}

/**
 * The lists ticked when the download card opens: the ones this browser packed last time that still exist,
 * else the Pre-raid and Raid lists, else every list (a player whose only list is for leveling still gets it).
 */
export function defaultBisAddonSelection(lists: readonly BisList[], packed: PackedBisLists | null): string[] {
  const usable = lists.filter(hasBisItems);
  const before = usable.filter((l) => packed?.lists[l.id] !== undefined);
  if (before.length > 0) return before.map((l) => l.id);
  const byPhase = usable.filter((l) => DEFAULT_BIS_ADDON_PHASES.includes(l.phase));
  return (byPhase.length > 0 ? byPhase : usable).map((l) => l.id);
}
