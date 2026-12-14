import type { BatchResult } from '../vendor/simforever/src/simulator';
import type { EquippedEffect } from './EquippedEffect';

export interface CheckedBatch {
  readonly result: BatchResult;
  /** Never empty by omission: what `result` does not include. */
  readonly unmodelled: readonly EquippedEffect[];
}
