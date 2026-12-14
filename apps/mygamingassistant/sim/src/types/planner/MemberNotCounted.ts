import type { AssumedEffect } from '../../AssumedEffect';
import type { EquippedEffect } from '../../EquippedEffect';
import type { UncomparedCraft } from './UncomparedCraft';
import type { Unsimulatable } from './Unsimulatable';

/**
 * What every number for a member leaves out: worn effects, and rotation abilities the engine only
 * partly does; the worn effects modelled on an assumption; and the guild's crafts never tried on them.
 */
export interface MemberNotCounted {
  readonly worn: readonly EquippedEffect[];
  readonly assumed: readonly AssumedEffect[];
  readonly abilities: readonly Unsimulatable[];
  readonly crafts: readonly UncomparedCraft[];
}
