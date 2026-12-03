import type { FactionRewards } from "@/games/wow-forever/types/reputation/factionRewards";
import type { ReputationFaction } from "@/games/wow-forever/types/reputation/reputationFaction";
import type { RewardTag } from "@/games/wow-forever/types/reputation/rewardTag";

/** What the list shows for the viewer and filters. */
export interface ReputationView {
  groups: readonly FactionRewards[];
  shown: number;
  /** Rewards only the other side can earn or use — never listed. */
  otherSide: number;
  /** Rewards the viewer could see, per tag (before the Show and faction filters). */
  tagCounts: Readonly<Record<RewardTag, number>>;
  /** Factions the viewer's side can earn, for the faction picker. */
  factions: readonly ReputationFaction[];
}
