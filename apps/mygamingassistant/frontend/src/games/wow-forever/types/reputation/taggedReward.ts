import type { ClientItem } from "@/games/wow-forever/types/clientItem";
import type { ReputationReward } from "@/games/wow-forever/types/reputation/reputationReward";
import type { RewardFit } from "@/games/wow-forever/types/reputation/rewardFit";

/** A reward with its tag, and its item-list entry when it has one (so the tooltip shows stats at once). */
export interface TaggedReward {
  reward: ReputationReward;
  fit: RewardFit;
  item: ClientItem | undefined;
}
