import type { FactionEarn } from "./factionEarn";
import type { ReputationFaction } from "./reputationFaction";
import type { ReputationReward } from "./reputationReward";

/** The reputation page's decoded data. */
export interface ReputationData {
  rewards: readonly ReputationReward[];
  factions: ReadonlyMap<number, ReputationFaction>;
  earn: ReadonlyMap<number, FactionEarn>;
  clientBuild: string;
}
