import type { AuraDefinition, CastReaction, Reaction } from '../../vendor/simforever/src/engine';

/** What one worn line does in a fight, in the engine's terms. */
export interface GearBehaviour {
  readonly reactions?: readonly Reaction[];
  readonly castReactions?: readonly CastReaction[];
  /** Put on at the pull: a standing bonus, or one that runs a Use on its cooldown. */
  readonly openingAuras?: readonly AuraDefinition[];
}
