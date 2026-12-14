import type { CombatStyleId } from '../../vendor/simforever/src/game/character/ids';
import { liveEquipment } from '../../vendor/simforever/src/game/items/equipment';
import type { Equipment, EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';
import { REQUIRED_SLOTS_BY_STYLE } from '../config/combatStyles';

/**
 * Why a combat style can't use this gear. The engine silently drops a weapon
 * the style has no hand for, so that has to be caught here.
 */
export function weaponProblems(equipment: Equipment, style: CombatStyleId): string[] {
  const live = liveEquipment(equipment, style);
  const problems = (Object.keys(equipment) as EquipmentSlot[])
    .filter((slot) => !(slot in live))
    .map((slot) => `it cannot use the ${slot} item`);
  const required = REQUIRED_SLOTS_BY_STYLE[style];
  if (!required.some((set) => set.every((slot) => slot in equipment))) {
    problems.push(`it needs ${required.map((set) => set.join(' + ')).join(' or ')}`);
  }
  return problems;
}
