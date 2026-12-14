import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';
import { ENCHANTS } from '../../vendor/simforever/src/game/items/itemData';
import { ENGINE_ENCHANT_BY_ARMORY_TEXT, PERMANENT_ENCHANT_PREFIX } from '../config/enchants';
import type { Mapped } from '../types/Mapped';
import type { SimItem } from '../types/SimItem';

/** The item's permanent enchant. Oils, stones and poisons are the preset's consumables. */
export function mapEnchant(item: SimItem, slot: EquipmentSlot): Mapped<number | undefined> {
  const fail = (reason: string) => ({ value: undefined, reasons: [`${slot} (${item.name}): ${reason}`] });
  if (item.permanently_enchanted === null) return fail('whether it has a permanent enchant is not known');

  const lines = item.enchantments.filter((line) => line.startsWith(PERMANENT_ENCHANT_PREFIX));
  if (lines.length !== (item.permanently_enchanted ? 1 : 0)) return fail('its permanent enchant cannot be read');
  if (lines.length === 0) return { value: undefined, reasons: [] };

  const text = lines[0].slice(PERMANENT_ENCHANT_PREFIX.length);
  const name = ENGINE_ENCHANT_BY_ARMORY_TEXT.get(text);
  const enchant = ENCHANTS.find((candidate) => candidate.name === name && candidate.slots.includes(slot));
  if (!enchant) return fail(`the sim has no "${text}" enchant for this slot`);
  return { value: enchant.id, reasons: [] };
}
