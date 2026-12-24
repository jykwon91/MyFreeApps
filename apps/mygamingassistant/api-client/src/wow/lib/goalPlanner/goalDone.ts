import { PLANNER_PROFESSION_LABELS } from "../../data/goalPlanner/goalPlannerConfig";
import type { ProfessionGoal } from "../../types/goalPlanner/professionGoal";

/** The skill is already at (or past) the goal, so the profession has nothing to do. */
export function goalIsDone(goal: ProfessionGoal): boolean {
  return goal.target <= Math.max(goal.current, 1);
}

export function goalDoneText(goal: ProfessionGoal): string {
  return `${PLANNER_PROFESSION_LABELS[goal.profession]} is already at ${goal.current}, so it has nothing to do.`;
}
