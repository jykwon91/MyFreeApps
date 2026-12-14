import type { EquipmentSlot } from '../../../vendor/simforever/src/game/items/Item';
import type { Unsimulatable } from './Unsimulatable';

/** A recipe the guild knows that the sim can't run, with what it takes to say who it could be for. */
export type UnsimulatableCraft = Unsimulatable & {
  /** Slugs of the members who know the recipe. */
  readonly crafters: readonly string[];
} & (
    | { readonly kind: 'item'; readonly itemId: number; readonly bindsOnPickup: boolean }
    | {
        readonly kind: 'enchant';
        /** Engine slots the recipe's name states. */
        readonly slots: readonly EquipmentSlot[];
        /** null = the sim has no enchant for the recipe. */
        readonly enchantId: number | null;
      }
  );
