import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import type { GoalPlanState } from "@mygamingassistant/api-client/wow/types/goalPlanner/goalPlanState";
import { useState } from "react";

type ReadyPlan = Extract<GoalPlanState, { status: typeof LOAD_STATUS.ready }>;

export interface KeptGoalPlan {
  /** The plan to draw: the newest one, or (while the next is being worked out) the last one that was ready. */
  state: GoalPlanState;
  /** An older plan is on screen while the new one is worked out. */
  isUpdating: boolean;
}

/**
 * A plan that is being worked out again (a profession added, so its crafting file loads) keeps showing the last one with
 * a note, rather than going back to the loading outline after every edit. The outline is for the first load only.
 */
export function useKeptGoalPlan(live: GoalPlanState): KeptGoalPlan {
  const [last, setLast] = useState<ReadyPlan | null>(null);
  // `useGoalPlan` hands back a new object each render: only a different plan or price state counts as a new one.
  if (live.status === LOAD_STATUS.ready && (last === null || live.plan !== last.plan || live.withoutPrices !== last.withoutPrices)) setLast(live);
  if (live.status === LOAD_STATUS.loading && last) return { state: last, isUpdating: true };
  return { state: live, isUpdating: false };
}
