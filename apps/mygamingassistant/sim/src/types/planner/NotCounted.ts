import type { AssumedEffect } from '../../AssumedEffect';
import type { EquippedEffect } from '../../EquippedEffect';

/** What the numbers of a verdict leave out, or take for granted. */
export interface NotCounted {
  /** Effects the new item or enchant, or a set bonus it starts, has that the engine doesn't model. */
  readonly gained: readonly EquippedEffect[];
  /** The same for what it replaces, and the set bonuses it ends. */
  readonly lost: readonly EquippedEffect[];
  readonly assumptions: readonly string[];
  /** Worn effects modelled on an assumption that the change brings in and takes away. */
  readonly assumed: { readonly gained: readonly AssumedEffect[]; readonly lost: readonly AssumedEffect[] };
}
