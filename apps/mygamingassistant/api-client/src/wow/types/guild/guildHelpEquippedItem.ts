/** One item a guild member currently wears (`GET /api/wow/guilds/{slug}/help`). */
export interface GuildHelpEquippedItem {
  /** Blizzard's slot: HEAD, NECK, WRIST, MAIN_HAND, FINGER_1, etc. */
  slot: string;
  item_id: number;
  name: string;
  item_level: number;
  /** Blizzard's inventory_type: HEAD, TWOHWEAPON, SHIELD, WEAPONMAINHAND, etc. */
  inventory_type: string;
  /** Every enchant line on it, temporary ones (a Spellstone, an oil) included. */
  enchantments: string[];
  /** Whether one of them is permanent; null on a sheet stored before that was read. */
  permanently_enchanted: boolean | null;
}
