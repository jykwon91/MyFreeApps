import type { EquippedEffect } from './EquippedEffect';

/** A worn effect the result models on an assumption, which travels with the number. */
export interface AssumedEffect extends EquippedEffect {
  /** The `GEAR_EFFECT_RULES` id. */
  readonly rule: string;
  readonly assumption: string;
}
