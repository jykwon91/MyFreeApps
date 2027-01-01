import type { TalentBuildPreset } from "./talentBuildPreset";
import type { TalentPlan } from "./talentPlan";

/** The talents section's data: no build of ours for the choice, loading, failed, or the plan. */
export type BuildTalentsState =
  | { status: "none" }
  | { status: "loading" }
  | { status: "error"; retry: () => void; retrying: boolean }
  | { status: "ready"; preset: TalentBuildPreset; plan: TalentPlan };
