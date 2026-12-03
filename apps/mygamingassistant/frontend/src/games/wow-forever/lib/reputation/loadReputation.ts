import { decodeReputation } from "@/games/wow-forever/lib/reputation/decodeReputation";
import type { ReputationData } from "@/games/wow-forever/types/reputation/reputationData";
import type { ReputationDataFiles } from "@/games/wow-forever/types/reputation/reputationDataFiles";

let cached: Promise<ReputationData> | null = null;

/** The reputation page's data, loaded once in its own chunks (a failed load is tried again next time). */
export function loadReputation(): Promise<ReputationData> {
  if (!cached) {
    cached = Promise.all([
      import("@/games/wow-forever/data/reputation/reputationRewards.json"),
      import("@/games/wow-forever/data/reputation/classic/reputationRewardSources.json"),
    ]).then(([rewards, sources]) =>
      decodeReputation({ rewards: rewards.default, sources: sources.default } as unknown as ReputationDataFiles),
    );
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
