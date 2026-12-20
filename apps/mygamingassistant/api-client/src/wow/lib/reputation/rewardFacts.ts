import { REPUTATION_TEXT } from "../../data/reputation/reputationConfig";
import type { ClientItem } from "../../types/clientItem";
import type { ReputationReward } from "../../types/reputation/reputationReward";
import { priceText } from "../recipeVendors/vendorText";

/** What a reward asks and costs besides its standing: "1g 50s", "Level 55", "Needs skill 300", "Binds when picked up". */
export function rewardFacts(reward: ReputationReward, item: Pick<ClientItem, "requiredLevel"> | undefined): string[] {
  const facts = [priceText(reward.price) ?? REPUTATION_TEXT.priceUnknown];
  if (item && item.requiredLevel > 0) facts.push(`Level ${item.requiredLevel}`);
  if (reward.skill !== null) facts.push(`Needs skill ${reward.skill}`);
  if (reward.bindOnPickup) facts.push("Binds when picked up");
  return facts;
}
