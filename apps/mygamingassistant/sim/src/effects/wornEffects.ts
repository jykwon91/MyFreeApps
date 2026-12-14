import { liveEquipment, wornSets } from '../../vendor/simforever/src/game/items/equipment';
import type { Equipment } from '../../vendor/simforever/src/game/items/Item';
import { ENCHANTS_BY_ID, ITEMS_BY_ID } from '../../vendor/simforever/src/game/items/itemData';
import type { CombatStyleId } from '../../vendor/simforever/src/game/character/ids';
import { SET_EFFECT_SLOT } from '../config/slots';
import type { EquippedEffect } from '../EquippedEffect';
import type { WornLine } from '../types/WornLine';

/** An effect line the engine's item parser leaves out, and where it is worn. */
export type WornEffect = EquippedEffect & Pick<WornLine, 'origin'>;

/**
 * Every effect line the engine's item parser leaves out of what is worn: items and their enchants in
 * the slots the combat style uses, and the bonuses of the sets those complete.
 */
export function wornEffects(equipment: Equipment, style: CombatStyleId): WornEffect[] {
  const fromGear = Object.entries(liveEquipment(equipment, style)).flatMap(([slot, equipped]) => {
    if (!equipped) return [];
    const item = ITEMS_BY_ID.get(equipped.itemId);
    const enchant = equipped.enchantId === undefined ? undefined : ENCHANTS_BY_ID.get(equipped.enchantId);
    return [
      ...(item?.unmodelled ?? []).map((effect) => ({ ...effect, slot, source: item!.name, origin: 'item' as const })),
      ...(enchant?.unmodelled ?? []).map((effect) => ({ ...effect, slot, source: enchant!.name, origin: 'enchant' as const })),
    ];
  });
  const fromSets = wornSets(equipment, style).flatMap((worn) =>
    worn.bonuses.flatMap((bonus) =>
      bonus.unmodelled.map((effect) => ({
        ...effect,
        slot: SET_EFFECT_SLOT,
        source: `${worn.set.name} (${bonus.pieces})`,
        origin: 'set' as const,
      })),
    ),
  );
  return [...fromGear, ...fromSets];
}
