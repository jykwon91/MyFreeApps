import { ENCHANT_SLOT_TARGETS } from "../../data/guild/guildHelpConfig";
import type { GuildHelpEquippedItem } from "../../types/guild/guildHelpEquippedItem";

/** Check whether a worn item's slot + inventory_type matches an enchant slot target. */
export function itemMatchesEnchantSlot(item: GuildHelpEquippedItem, enchantSlotName: string): boolean {
  const target = ENCHANT_SLOT_TARGETS[enchantSlotName as keyof typeof ENCHANT_SLOT_TARGETS];
  if (!target) return false;
  if (!target.blizzardSlots.includes(item.slot)) return false;
  if (target.inventoryTypeIs !== null && item.inventory_type !== target.inventoryTypeIs) return false;
  if (target.inventoryTypesNot.includes(item.inventory_type)) return false;
  return true;
}
