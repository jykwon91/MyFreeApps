/**
 * A member's resistance to each school from what they wear: the items' own resistance, and every
 * "+N <School> Resistance" or "+N All Resistances" line on an item, its enchant or a set it completes.
 */
import { resolveCombatStyle } from '../../vendor/simforever/src/game/character/combatStyles';
import { liveEquipment } from '../../vendor/simforever/src/game/items/equipment';
import { ITEMS_BY_ID } from '../../vendor/simforever/src/game/items/itemData';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { RESISTANCE_LINE } from '../config/resistFights';
import { wornEffects } from '../effects/wornEffects';
import type { ResistSchool } from '../types/resist/ResistSchool';

export function wornResistance(profile: CharacterProfile, school: ResistSchool): number {
  const { characterClass, combatStyle } = profile.character;
  const style = resolveCombatStyle(characterClass, combatStyle);
  const fromItems = Object.values(liveEquipment(profile.equipment, style)).reduce(
    (sum, equipped) => sum + (equipped ? (ITEMS_BY_ID.get(equipped.itemId)?.resistances[school] ?? 0) : 0),
    0,
  );
  const fromLines = wornEffects(profile.equipment, style).reduce((sum, line) => {
    const match = RESISTANCE_LINE.exec(line.text);
    if (!match) return sum;
    const named = match[2].toLowerCase();
    return named === 'all' || named === school ? sum + Number(match[1]) : sum;
  }, 0);
  return fromItems + fromLines;
}
