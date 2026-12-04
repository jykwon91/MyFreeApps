import type { TalentPlanPoint } from "./talentPlanPoint";
import type { TalentBuild } from "../talents/talentBuild";
import type { TalentOrderEntry } from "../talents/talentOrderEntry";

/** A suggested build resolved against a class's talent trees. */
export interface TalentPlan {
  build: TalentBuild;
  order: readonly TalentOrderEntry[];
  points: readonly TalentPlanPoint[];
}
