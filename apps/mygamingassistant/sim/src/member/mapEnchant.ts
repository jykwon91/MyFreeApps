import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';
import { CLIENT_ENCHANT_ID_BASE, ENCHANTS } from '../../vendor/simforever/src/game/items/itemData';
import { CLIENT_ENCHANTS_BY_NAME } from '../items/clientEnchants';
import { ENGINE_ENCHANT_BY_ARMORY_TEXT, PERMANENT_ENCHANT_PREFIX } from '../config/enchants';
import type { Mapped } from '../types/Mapped';
import type { SimItem } from '../types/SimItem';

/**
 * The item's permanent enchant. Oils, stones and poisons are the preset's consumables.
 *
 * The engine's own enchant wins where `ENGINE_ENCHANT_BY_ARMORY_TEXT` names one for this slot
 * (Crusader's proc is only on the engine's); its enchant picker offers each on some slots only, and
 * the armory saying the item carries it settles the slot. Otherwise the client enchant of that name:
 * several rows may share a name, and are only used when they do exactly the same thing.
 */
export function mapEnchant(item: SimItem, slot: EquipmentSlot): Mapped<number | undefined> {
  const fail = (reason: string) => ({ value: undefined, reasons: [`${slot} (${item.name}): ${reason}`] });
  if (item.permanently_enchanted === null) return fail('whether it has a permanent enchant is not known');

  const lines = item.enchantments.filter((line) => line.startsWith(PERMANENT_ENCHANT_PREFIX));
  if (lines.length !== (item.permanently_enchanted ? 1 : 0)) return fail('its permanent enchant cannot be read');
  if (lines.length === 0) return { value: undefined, reasons: [] };

  const text = lines[0].slice(PERMANENT_ENCHANT_PREFIX.length);
  const name = ENGINE_ENCHANT_BY_ARMORY_TEXT.get(text);
  const engine = ENCHANTS.find((candidate) => candidate.name === name && candidate.slots.includes(slot));
  if (engine) return { value: engine.id, reasons: [] };

  const candidates = CLIENT_ENCHANTS_BY_NAME.get(text) ?? [];
  if (candidates.length === 0) return fail(`the sim has no "${text}" enchant`);
  if (new Set(candidates.map((candidate) => JSON.stringify(candidate.effects))).size > 1) {
    return fail(`"${text}" is several client enchants that do different things`);
  }
  const [enchant] = candidates;
  if (enchant.missing.length > 0) return fail(`"${text}" can't be simulated. ${enchant.missing.join(' ')}`);
  return { value: CLIENT_ENCHANT_ID_BASE + enchant.id, reasons: [] };
}
