import type { UnmodelledEffect } from '../vendor/simforever/src/game/items/Item';

/** An effect on equipped gear that the engine leaves out of the result. */
export interface EquippedEffect extends UnmodelledEffect {
  readonly slot: string;
  /** The item's or enchant's name. */
  readonly source: string;
}
