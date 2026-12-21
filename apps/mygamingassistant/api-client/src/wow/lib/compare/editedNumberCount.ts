import type { CompareItem } from "../../types/compareItem";
import { changedStatKeys, sameWeapon } from "../itemNumbers";

/** How many of a game-file item's numbers (each stat, armor, the weapon) the player has changed; 0 for an item not picked from the files. */
export function editedNumberCount(item: CompareItem): number {
  const baseline = item.origin?.baseline;
  if (!baseline) return 0;
  const armor = item.armor === baseline.armor ? 0 : 1;
  const weapon = sameWeapon(item.weapon, baseline.weapon) ? 0 : 1;
  return changedStatKeys(item.stats, baseline.stats).length + armor + weapon;
}
