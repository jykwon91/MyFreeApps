import type { ClassId } from '../../vendor/simforever/src/game/character/ids';

/** An effect line that provably changes nothing in a simulated fight, and why. */
export interface IrrelevantRule {
  readonly id: string;
  /** The whole line, anchored: a rule never claims a line it was not written for. */
  readonly pattern: RegExp;
  readonly reason: string;
  /** Classes the engine does read it for; the line stays not modelled for them. */
  readonly exceptFor?: readonly ClassId[];
}
