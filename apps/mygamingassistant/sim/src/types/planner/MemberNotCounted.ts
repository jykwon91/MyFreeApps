import type { AssumedEffect } from '../../AssumedEffect';
import type { EquippedEffect } from '../../EquippedEffect';
import type { Unsimulatable } from './Unsimulatable';

/**
 * What every number for a member leaves out: worn effects, and rotation abilities the engine only
 * partly does; the worn effects modelled on an assumption; and what the profile assumes that the
 * sheet doesn't say.
 */
export interface MemberNotCounted {
  readonly worn: readonly EquippedEffect[];
  readonly assumed: readonly AssumedEffect[];
  readonly abilities: readonly Unsimulatable[];
  readonly assumptions: readonly string[];
}
