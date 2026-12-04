import type { LOAD_STATUS } from "../../data/loadStatus";
import type { GoalPlan } from "./goalPlan";

/** The plan while its data loads, if a file failed, and once it's worked out. */
export type GoalPlanState =
  | { status: typeof LOAD_STATUS.loading }
  | { status: typeof LOAD_STATUS.error; retry: () => void }
  | { status: typeof LOAD_STATUS.ready; plan: GoalPlan; withoutPrices: boolean };
