import type { MemberNotCounted } from '../planner/MemberNotCounted';
import type { Role } from '../planner/Role';
import type { FightMetrics } from './FightMetrics';
import type { ResultSubmission } from './ResultSubmission';

export interface PlanSubmission {
  readonly mode: Role;
  readonly preset_id: string;
  readonly baseline: {
    readonly cache_key: string;
    readonly not_counted: MemberNotCounted;
    /** null = the server already holds this key's numbers. */
    readonly metrics: readonly FightMetrics[] | null;
  };
  /** Every candidate the member has now. */
  readonly results: readonly ResultSubmission[];
}
