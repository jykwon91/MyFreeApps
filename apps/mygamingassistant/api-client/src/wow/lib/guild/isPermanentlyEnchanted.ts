import type { GuildHelpEquippedItem } from "../../types/guild/guildHelpEquippedItem";

/**
 * Whether a worn item already has a permanent enchant. A Spellstone, an oil, a sharpening stone, a poison or
 * a Shaman imbue is a temporary enchant: it sits in `enchantments` too but leaves the slot open. A sheet
 * stored before Blizzard's slot type was read says null, and then any enchant line counts, as it used to.
 */
export function isPermanentlyEnchanted(item: GuildHelpEquippedItem): boolean {
  return item.permanently_enchanted ?? item.enchantments.length > 0;
}
