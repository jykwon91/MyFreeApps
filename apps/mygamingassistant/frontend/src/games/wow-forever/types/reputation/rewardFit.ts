import type { RewardTag } from "@/games/wow-forever/types/reputation/rewardTag";

/** A reward's tag and what it says: "Warlock", "Tailoring", "Anyone", "Not for you". */
export interface RewardFit {
  tag: RewardTag;
  label: string;
  /** Why — "Has stats a Warlock wants" — a short reason. */
  reason: string;
}
