import type { EquipmentSlot } from '../../../vendor/simforever/src/game/items/Item';

interface CandidateBase {
  readonly slot: EquipmentSlot;
  /** The item's or enchant's name. */
  readonly name: string;
  readonly crafters: readonly string[];
}

/** One change to try on a member: a crafted item in a slot, or an enchant on the item in it. */
export type Candidate =
  | (CandidateBase & { readonly kind: 'item'; readonly itemId: number; readonly needs: string | null })
  | (CandidateBase & {
      readonly kind: 'enchant';
      /** The enchanting recipe's spell. */
      readonly spell: number;
      /** The engine's enchant it puts on. */
      readonly enchantId: number;
    });
