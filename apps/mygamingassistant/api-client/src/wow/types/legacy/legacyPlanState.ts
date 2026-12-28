import type { LegacyChangeResult } from "./legacyChangeResult";
import type { LegacyPlan } from "./legacyPlan";

/** The planner's plan, kept in the URL, and the changes it allows. */
export interface LegacyPlanState {
  plan: LegacyPlan;
  /** The address named a plan no character could have. */
  brokenLink: boolean;
  /** Decided against the newest address, so quick taps in one frame each see the one before. */
  add: (tree: number, node: number) => LegacyChangeResult;
  remove: (tree: number, node: number) => LegacyChangeResult;
  reset: () => void;
  /** Writes a plan taken earlier (Reset's Undo) only while no point has been spent since; says whether it did. */
  restore: (plan: LegacyPlan) => boolean;
}
