import type { EquipmentSlot } from '../../../vendor/simforever/src/game/items/Item';
import type { CandidateResult } from './CandidateResult';

export interface SlotResult {
  readonly slot: EquipmentSlot;
  /** How many candidates were simulated for the slot. */
  readonly tried: number;
  /** Best first. Not necessarily upgrades: read each verdict. */
  readonly kept: readonly CandidateResult[];
}
