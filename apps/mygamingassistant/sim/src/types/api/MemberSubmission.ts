import type { PlanSubmission } from './PlanSubmission';

/** The body of POST /wow/sim-export/results. */
export interface MemberSubmission {
  readonly slug: string;
  readonly sheet_hash: string;
  /** null = the member can't be simulated. */
  readonly plan: PlanSubmission | null;
}
