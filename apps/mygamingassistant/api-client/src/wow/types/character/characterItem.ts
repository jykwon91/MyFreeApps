import type { CharacterItemSet } from "./characterItemSet";
import type { CharacterItemStat } from "./characterItemStat";
import type { CharacterItemWeapon } from "./characterItemWeapon";

/** An item the character wears, with the stats it actually rolled (`GET /wow/characters/{slug}`). */
export interface CharacterItem {
  /** Blizzard's slot: HEAD, NECK, FINGER_1, MAIN_HAND, RANGED, AMMO… */
  slot: string;
  item_id: number;
  name: string;
  /** poor / common / uncommon / rare / epic / legendary / artifact / heirloom */
  quality: string;
  item_level: number;
  /** Blizzard's inventory type: HEAD, TWOHWEAPON, WEAPONMAINHAND… */
  inventory_type: string;
  inventory_type_name: string;
  subclass_name: string | null;
  binding: string | null;
  armor: string | null;
  weapon: CharacterItemWeapon | null;
  stats: CharacterItemStat[];
  enchantments: string[];
  /** Whether it has a permanent enchant (an oil or stone is temporary); absent or null = not known. */
  permanently_enchanted?: boolean | null;
  /** "Use: …" / "Equip: …" lines. */
  spells: string[];
  set_name: string | null;
  /** The set's pieces and bonuses; absent or null = no set, or not read. */
  item_set?: CharacterItemSet | null;
  requirements: string[];
  durability: string | null;
  durability_low: boolean;
  description: string | null;
}
