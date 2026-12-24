import type { PlanPhase } from "../../types/goalPlanner/planPhase";

/** Each trip's first stop number, so the numbers run on through the whole route: 1, then one more than the stops before it. */
export function phaseFirstNumbers(phases: readonly PlanPhase[]): number[] {
  return phases.reduce<number[]>((acc, _phase, i) => [...acc, i === 0 ? 1 : acc[i - 1] + phases[i - 1].stops.length], []);
}
