import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';
import { ENGINE_SLOT_BY_BLIZZARD_SLOT } from '../config/slots';
import type { SimItem } from '../types/SimItem';

/** The engine slot an equipped item fills; hands and the ranged slot depend on what is in them. */
export function engineSlot(item: SimItem): EquipmentSlot | undefined {
  switch (item.slot) {
    case 'MAIN_HAND':
      return item.inventory_type === 'TWOHWEAPON' ? 'twoHand' : 'mainHand';
    case 'OFF_HAND':
      return item.inventory_type === 'SHIELD' ? 'shield' : 'offHand';
    case 'RANGED':
      return item.inventory_type === 'RELIC' ? 'relic' : 'ranged';
    default:
      return ENGINE_SLOT_BY_BLIZZARD_SLOT.get(item.slot);
  }
}
