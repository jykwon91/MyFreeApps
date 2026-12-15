import { characterClassId } from "../character/characterClassId";
import { APPLIER_SLOTS } from "../../data/guild/enchantApplierConfig";
import type { EnchantApplier } from "../../types/guild/enchantApplier";
import type { GuildHelpEquippedItem } from "../../types/guild/guildHelpEquippedItem";
import type { GuildHelpMember } from "../../types/guild/guildHelpMember";

/** Whether the item fits this worn slot at all, whoever wears it. */
export function applierFitsSlot(applier: EnchantApplier, item: GuildHelpEquippedItem): boolean {
  return applier.slots.some((fit) => APPLIER_SLOTS[fit]?.blizzardSlot === item.slot);
}

/** Whether this member can put it on this item: their class and level, and the item's level (0 = unknown). */
export function applierUsable(applier: EnchantApplier, member: GuildHelpMember, item: GuildHelpEquippedItem): boolean {
  if (member.level < applier.level) return false;
  if (item.item_level > 0 && item.item_level < applier.itemLevelMin) return false;
  if (applier.classes === null) return true;
  const classId = member.class_name ? characterClassId(member.class_name) : undefined;
  return classId !== undefined && applier.classes.includes(classId);
}
