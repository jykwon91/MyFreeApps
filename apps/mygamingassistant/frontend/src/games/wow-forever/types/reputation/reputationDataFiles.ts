import type { ReputationRewardsFile } from "@/games/wow-forever/types/reputation/reputationRewardsFile";
import type { ReputationSourcesFile } from "@/games/wow-forever/types/reputation/reputationSourcesFile";

/** The two generated files the reputation page reads. */
export interface ReputationDataFiles {
  rewards: ReputationRewardsFile;
  sources: ReputationSourcesFile;
}
