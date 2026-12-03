import type { FactionEarn } from "@/games/wow-forever/types/reputation/factionEarn";
import type { ReputationFaction } from "@/games/wow-forever/types/reputation/reputationFaction";
import type { TaggedReward } from "@/games/wow-forever/types/reputation/taggedReward";

/** One faction's card: its rewards that pass the filters, lowest standing first, and how to earn it. */
export interface FactionRewards {
  faction: ReputationFaction;
  rewards: readonly TaggedReward[];
  earn: FactionEarn | null;
}
