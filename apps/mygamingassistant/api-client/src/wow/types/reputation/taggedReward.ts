import type { ClientItem } from "../clientItem";
import type { ReputationReward } from "./reputationReward";
import type { RewardFit } from "./rewardFit";

/** A reward with its tag, and its item-list entry when it has one (so the tooltip shows stats at once). */
export interface TaggedReward {
  reward: ReputationReward;
  fit: RewardFit;
  item: ClientItem | undefined;
}
