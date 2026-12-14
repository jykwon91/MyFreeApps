import type { EquippedEffect } from '../../EquippedEffect';
import type { Role } from '../planner/Role';
import type { Unsimulatable } from '../planner/Unsimulatable';
import type { FightMetrics } from './FightMetrics';
import type { ResultSubmission } from './ResultSubmission';

export interface PlanSubmission {
  readonly mode: Role;
  readonly preset_id: string;
  readonly baseline: {
    readonly cache_key: string;
    readonly not_counted: { readonly worn: readonly EquippedEffect[]; readonly abilities: readonly Unsimulatable[] };
    /** null = the server already holds this key's numbers. */
    readonly metrics: readonly FightMetrics[] | null;
  };
  /** Every candidate the member has now. */
  readonly results: readonly ResultSubmission[];
}
