import type { RewardShow } from "@/games/wow-forever/types/reputation/rewardShow";

/** The reputation page's filters, held in the URL. */
export interface ReputationFilters {
  show: RewardShow;
  /** Null = every faction. */
  factionId: number | null;
}
