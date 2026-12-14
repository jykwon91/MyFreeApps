/** One equipped item, as the backend's sim export sends it. */
export interface SimItem {
  /** Blizzard's slot type: HEAD, FINGER_1, MAIN_HAND, RANGED... */
  readonly slot: string;
  readonly item_id: number;
  readonly name: string;
  readonly inventory_type: string;
  readonly enchantments: readonly string[];
  /** null = not known. */
  readonly permanently_enchanted: boolean | null;
  /** The armory's "N Armor" line; null when it has none. */
  readonly armor: string | null;
  /** The armory's stat lines ("+8 Intellect", "+22 Shadow Damage"): what this copy has, a random suffix included. */
  readonly stats: readonly string[];
}
