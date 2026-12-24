import type { LOAD_STATUS } from "../../data/loadStatus";
import type { GoalPlan } from "./goalPlan";

/**
 * The plan while its data loads, if a file failed (`retrying`: a retry of it is under way), and once it's worked out
 * (`isCurrent`: it is for the goals as they are now; typing re-plans from a deferred copy, so for a moment it is the last edit's).
 */
export type GoalPlanState =
  | { status: typeof LOAD_STATUS.loading }
  | { status: typeof LOAD_STATUS.error; retry: () => void; retrying: boolean }
  | { status: typeof LOAD_STATUS.ready; plan: GoalPlan; withoutPrices: boolean; isCurrent: boolean };
