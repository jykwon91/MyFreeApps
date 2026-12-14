import type { BatchResult } from '../vendor/simforever/src/simulator';
import type { AssumedEffect } from './AssumedEffect';
import type { EquippedEffect } from './EquippedEffect';
import type { IrrelevantEffect } from './IrrelevantEffect';

export interface CheckedBatch {
  readonly result: BatchResult;
  /** Never empty by omission: what `result` does not include. */
  readonly unmodelled: readonly EquippedEffect[];
  /** Also left out, by a rule that says why it can't change the fight (`config/irrelevantEffects.ts`). */
  readonly irrelevant: readonly IrrelevantEffect[];
  /** Modelled, on an assumption that travels with the number (`effects/gearEffectRules.ts`). */
  readonly assumed: readonly AssumedEffect[];
}
