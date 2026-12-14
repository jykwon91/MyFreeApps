import type { Comparison } from './Comparison';
import type { Outcome } from './Outcome';

/** One thing a role is judged on. */
export interface Metric {
  readonly id: 'dps' | 'survival' | 'threat' | 'healing_tank' | 'healing_raid';
  readonly outcome: Outcome;
  readonly gain: number | null;
  readonly borderline: boolean;
  /** Keyed by the sample compared: survival has deaths and damageTaken. */
  readonly comparisons: Readonly<Record<string, Comparison>>;
}
