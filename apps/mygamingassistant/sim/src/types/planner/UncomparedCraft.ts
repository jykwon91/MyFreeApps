import type { EquipmentSlot } from '../../../vendor/simforever/src/game/items/Item';

/** Something the guild can make for one of a member's slots that was not compared, as the sim can't run it. */
export interface UncomparedCraft {
  readonly slot: EquipmentSlot;
  readonly kind: 'item' | 'enchant';
  readonly name: string;
  /** The item's id; null for an enchant, which its recipe's name identifies. */
  readonly item: number | null;
  readonly crafters: readonly string[];
}
