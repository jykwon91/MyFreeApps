import type { TalentPlanPoint } from "@/games/wow-forever/types/builds/talentPlanPoint";
import type { TalentBuild } from "@/games/wow-forever/types/talents/talentBuild";
import type { TalentOrderEntry } from "@/games/wow-forever/types/talents/talentOrderEntry";

/** A suggested build resolved against a class's talent trees. */
export interface TalentPlan {
  build: TalentBuild;
  order: readonly TalentOrderEntry[];
  points: readonly TalentPlanPoint[];
}
