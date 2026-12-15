import type { FightKind } from '../planner/FightKind';

/** The member's own numbers in one fight: means over the iterations. */
export interface FightMetrics {
  readonly fight: FightKind;
  readonly dps: number;
  readonly tps: number;
  readonly hps: number;
  readonly deaths: number;
  readonly damage_taken: number;
  /** In a resistance fight: the member's resistance to its school. */
  readonly resistance: number | null;
}
