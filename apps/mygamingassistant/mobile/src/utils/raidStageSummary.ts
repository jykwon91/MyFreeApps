import { stageProgress } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepProgress";
import type { PreBisPlanState } from "@mygamingassistant/api-client/wow/hooks/usePreBisPlan";
import type { RaidPrepStage } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepStage";
import { RAID_PREP_MESSAGES, RAID_STAGE_NOTES } from "../constants/wowRaidPrep";

const NEEDS_PLAN: ReadonlySet<string> = new Set(["gear", "enchants"]);

/**
 * What a stage says under its title while shut. The count comes from the plan and the ticks alone, never from what a stage loads for itself
 * (its quests, recipes or prices), so a shut stage's count is right; a stage that needs the plan says so while it has none.
 */
export function raidStageSummary(stage: RaidPrepStage, plan: PreBisPlanState["status"]): string {
  if (NEEDS_PLAN.has(stage.id) && plan !== "ready") return plan === "loading" ? RAID_PREP_MESSAGES.planLoading : RAID_PREP_MESSAGES.planFailed;
  return stageProgress(stage) ?? RAID_STAGE_NOTES[stage.id] ?? RAID_PREP_MESSAGES.nothingToTick;
}
