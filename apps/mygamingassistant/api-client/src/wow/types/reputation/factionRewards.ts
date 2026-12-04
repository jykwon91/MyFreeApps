import type { FactionEarn } from "./factionEarn";
import type { ReputationFaction } from "./reputationFaction";
import type { TaggedReward } from "./taggedReward";

/** One faction's card: its rewards that pass the filters, lowest standing first, and how to earn it. */
export interface FactionRewards {
  faction: ReputationFaction;
  rewards: readonly TaggedReward[];
  earn: FactionEarn | null;
}
