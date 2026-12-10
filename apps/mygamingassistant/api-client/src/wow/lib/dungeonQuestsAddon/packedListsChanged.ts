import type { BisList } from "../../types/bisLists/bisList";
import type { PackedBisLists } from "../../types/dungeonQuestsAddon/packedBisLists";

/** Whether a list this browser packed into the addon has since changed or been deleted: the game has the old one. */
export function packedListsChanged(lists: readonly BisList[], packed: PackedBisLists | null): boolean {
  if (!packed) return false;
  return Object.entries(packed.lists).some(([id, updatedAt]) => lists.find((l) => l.id === id)?.updatedAt !== updatedAt);
}
