import type { Equipment, EquipmentSlot, Item } from '../../vendor/simforever/src/game/items/Item';
import { ITEMS_BY_ID, type RawItem } from '../../vendor/simforever/src/game/items/itemData';
import { IGNORED_BLIZZARD_SLOTS } from '../config/slots';
import { CLIENT_ITEMS } from '../items/clientItems';
import { addRolledItems, rolledClientItem, rolledItem } from '../items/rolledItems';
import type { Mapped } from '../types/Mapped';
import type { SimItem } from '../types/SimItem';
import { engineSlot } from './engineSlot';
import { mapEnchant } from './mapEnchant';

/**
 * The engine's item for what the member wears, or why there is none.
 *
 * A random suffix keeps the item id but changes the name and the stats: the client's base item with
 * the armory's lines (`rolledItems.ts`). A captured item can also carry an older name than the
 * client's, which the armory shows.
 */
function resolve(item: SimItem, rolled: RawItem[]): Item | string {
  const known = ITEMS_BY_ID.get(item.item_id);
  if (known && (known.name === item.name || CLIENT_ITEMS.get(item.item_id)?.name === item.name)) return known;
  const client = rolledClientItem(item.item_id);
  if (!client) return `${item.name} (item ${item.item_id}) is not in the sim's item data`;
  const built = rolledItem(item, client);
  if (!built.value) return built.reasons.join('; ');
  addRolledItems([built.value]);
  rolled.push(built.value);
  return ITEMS_BY_ID.get(built.value.id)!;
}

/** The member's equipment, and the rolled items it names (already added here; a job adds them in its thread). */
export function mapEquipment(items: readonly SimItem[]): Mapped<Equipment> & { readonly rolled: readonly RawItem[] } {
  const rolled: RawItem[] = [];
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
    const known = resolve(item, rolled);
    if (typeof known === 'string') {
      reasons.push(`${slot}: ${known}`);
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
  return { value, reasons, rolled };
}
