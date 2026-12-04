import type { ReputationRewardsFile } from "./reputationRewardsFile";
import type { ReputationSourcesFile } from "./reputationSourcesFile";

/** The two generated files the reputation page reads. */
export interface ReputationDataFiles {
  rewards: ReputationRewardsFile;
  sources: ReputationSourcesFile;
}
