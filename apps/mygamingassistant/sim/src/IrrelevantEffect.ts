import type { EquippedEffect } from './EquippedEffect';

/** An equipped effect the engine leaves out because it can't change the fight. */
export interface IrrelevantEffect extends EquippedEffect {
  /** The `IRRELEVANT_EFFECT_RULES` id. */
  readonly rule: string;
}
