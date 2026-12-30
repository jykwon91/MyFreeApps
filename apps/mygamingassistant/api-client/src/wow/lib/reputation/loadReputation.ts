import { decodeReputation } from "./decodeReputation";
import type { ReputationDataFiles } from "../../types/reputation/reputationDataFiles";
import type { ReputationData } from "../../types/reputation/reputationData";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The reputation page's data, loaded once in its own chunks (a failed load is tried again next time). */
export const loadReputation = memoizeUntilFailure<ReputationData>(() =>
  Promise.all([
    import("../../data/reputation/reputationRewards.json"),
    import("../../data/reputation/classic/reputationRewardSources.json"),
  ]).then(([rewards, sources]) =>
    decodeReputation({ rewards: rewards.default, sources: sources.default } as unknown as ReputationDataFiles),
  ),
);
