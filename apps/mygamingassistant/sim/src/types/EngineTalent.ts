import type { ClassId } from '../../vendor/simforever/src/game/character/ids';

/** The engine talent that sits where one of MGA's does. */
export interface EngineTalent {
  readonly characterClass: ClassId;
  readonly id: string;
  readonly name: string;
  /** MGA's name for it. */
  readonly sourceName: string;
  readonly maxRank: number;
}
