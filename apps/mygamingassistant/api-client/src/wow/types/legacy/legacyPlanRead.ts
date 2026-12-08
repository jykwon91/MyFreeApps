import type { LegacyPlan } from "./legacyPlan";

/** What a planner query names: the plan, and whether a `?b=` was refused. */
export interface LegacyPlanRead {
  plan: LegacyPlan;
  /** A `?b=` was given but no character could have it; the plan is empty. */
  broken: boolean;
}
