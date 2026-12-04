import { decodeReputation } from "./decodeReputation";
import type { ReputationData } from "../../types/reputation/reputationData";
import type { ReputationDataFiles } from "../../types/reputation/reputationDataFiles";

let cached: Promise<ReputationData> | null = null;

/** The reputation page's data, loaded once in its own chunks (a failed load is tried again next time). */
export function loadReputation(): Promise<ReputationData> {
  if (!cached) {
    cached = Promise.all([
      import("../../data/reputation/reputationRewards.json"),
      import("../../data/reputation/classic/reputationRewardSources.json"),
    ]).then(([rewards, sources]) =>
      decodeReputation({ rewards: rewards.default, sources: sources.default } as unknown as ReputationDataFiles),
    );
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
