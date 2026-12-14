import type { EquipmentSlot } from '../../../vendor/simforever/src/game/items/Item';

export interface CraftableEnchant {
  readonly spell: number;
  readonly name: string;
  readonly enchantId: number;
  /** Engine slots both the recipe and the engine's enchant allow. */
  readonly slots: readonly EquipmentSlot[];
  readonly crafters: readonly string[];
}
