import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';

/** One effect line on worn gear, and where it is worn: what a gear effect rule builds from. */
export interface WornLine {
  /** The equipment slot, or `SET_EFFECT_SLOT` for a set bonus. */
  readonly slot: EquipmentSlot | string;
  /** Whether the line is on the item, on its enchant, or on a set the items complete. */
  readonly origin: 'item' | 'enchant' | 'set';
  /** The item's, enchant's or set bonus's name: what the damage breakdown calls its damage. */
  readonly source: string;
  readonly kind: string;
  readonly text: string;
}
