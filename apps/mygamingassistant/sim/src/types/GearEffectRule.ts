import type { GearBehaviour } from './GearBehaviour';
import type { Wearer } from './Wearer';
import type { WornLine } from './WornLine';

/** An effect line the simulator models, keyed by its wording, and how. */
export interface GearEffectRule {
  readonly id: string;
  /** The whole line, anchored: a rule never claims a line it was not written for. */
  readonly pattern: RegExp;
  /**
   * What the result takes for granted to model it: a proc rate no source states, or a bonus the
   * default raid boss doesn't qualify for. Shown with every result that wears the line.
   */
  readonly assumption?: string | ((match: RegExpMatchArray) => string);
  /** Only where the line does what the rule builds (the boot enchant a Hunter's weave reads). */
  readonly appliesTo?: (line: WornLine) => boolean;
  /** Called once per simulated fight, so any cooldown it keeps is that fight's. */
  readonly build: (match: RegExpMatchArray, line: WornLine, wearer: Wearer) => GearBehaviour;
}
