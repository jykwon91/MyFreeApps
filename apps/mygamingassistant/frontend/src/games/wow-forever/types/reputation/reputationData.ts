import type { FactionEarn } from "@/games/wow-forever/types/reputation/factionEarn";
import type { ReputationFaction } from "@/games/wow-forever/types/reputation/reputationFaction";
import type { ReputationReward } from "@/games/wow-forever/types/reputation/reputationReward";

/** The reputation page's decoded data. */
export interface ReputationData {
  rewards: readonly ReputationReward[];
  factions: ReadonlyMap<number, ReputationFaction>;
  earn: ReadonlyMap<number, FactionEarn>;
  clientBuild: string;
}
