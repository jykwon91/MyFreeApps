import type { ClassId, CombatStyleId } from '../../vendor/simforever/src/game/character/ids';

/** Who wears the gear: what a gear effect needs that its line doesn't say (stamina's health is by class). */
export interface Wearer {
  readonly characterClass: ClassId;
  readonly style: CombatStyleId;
}
