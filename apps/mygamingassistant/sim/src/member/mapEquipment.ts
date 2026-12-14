import type { Equipment, EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';
import { ITEMS_BY_ID } from '../../vendor/simforever/src/game/items/itemData';
import { IGNORED_BLIZZARD_SLOTS } from '../config/slots';
import { CLIENT_ITEMS } from '../items/clientItems';
import type { Mapped } from '../types/Mapped';
import type { SimItem } from '../types/SimItem';
import { engineSlot } from './engineSlot';
import { mapEnchant } from './mapEnchant';

export function mapEquipment(items: readonly SimItem[]): Mapped<Equipment> {
  const value: Partial<Record<EquipmentSlot, { itemId: number; enchantId?: number }>> = {};
  const reasons: string[] = [];
  const worn = items.filter((item) => !IGNORED_BLIZZARD_SLOTS.has(item.slot));
  if (worn.length === 0) reasons.push('no equipped items are known');

  for (const item of worn) {
    const slot = engineSlot(item);
    if (!slot) {
      reasons.push(`${item.name}: the sim has no ${item.slot} slot`);
      continue;
    }
    if (value[slot]) {
      reasons.push(`${item.name}: two items in the ${slot} slot`);
      continue;
    }
    const known = ITEMS_BY_ID.get(item.item_id);
    // A random suffix keeps the item id but changes the name and the stats. A captured item can
    // also carry an older name than the client's, which the armory shows.
    if (!known || (known.name !== item.name && CLIENT_ITEMS.get(item.item_id)?.name !== item.name)) {
      reasons.push(`${slot}: ${item.name} (item ${item.item_id}) is not in the sim's item data`);
      continue;
    }
    if (!known.slots.includes(slot)) {
      reasons.push(`${slot}: the sim does not let ${item.name} go there`);
      continue;
    }
    const enchant = mapEnchant(item, slot);
    reasons.push(...enchant.reasons);
    value[slot] = { itemId: known.id, ...(enchant.value === undefined ? {} : { enchantId: enchant.value }) };
  }
  return { value, reasons };
}
