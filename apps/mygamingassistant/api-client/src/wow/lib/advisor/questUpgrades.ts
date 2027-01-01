/** Which quest-reward items are worth looking up: the ones that beat what the character wears. Pure. */
import { candidates } from "../../gear/rankGear";
import { planItemIds, upgradeFrom } from "./wornGear";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { ApiQuest } from "../../types/advisor/apiQuest";
import type { GearUpgrade } from "../../types/advisor/gearUpgrade";

export type QuestUpgradeInput = Omit<AdvisorInput, "recipeBook" | "reputation" | "cooldowns" | "recipeList" | "recipeSpells" | "questDetails" | "questLeads" | "services" | "unscoredEffects" | "now">;

/** Every item a quest gives (Blizzard's API, Classic data, the pre-raid plan) that would be an upgrade. */
export function questUpgrades(input: QuestUpgradeInput, apiQuests: readonly ApiQuest[]): GearUpgrade[] {
  const full = input as AdvisorInput;
  const planIds = planItemIds(full);
  const questItems = new Set(apiQuests.flatMap((q) => [...q.items, ...q.choices]));
  for (const candidate of candidates(input.itemList, input.gear, input.settings, input.score)) {
    if (candidate.sources.some((s) => s.kind === "quest")) questItems.add(candidate.item.id);
  }
  for (const slot of input.plan.slots) {
    for (const choice of [slot.pick, slot.fallback]) if (choice?.ways.some((w) => w.kind === "quest")) questItems.add(choice.ranked.item.id);
  }
  return [...questItems].flatMap((id) => {
    const item = input.items.get(id);
    const upgrade = item ? upgradeFrom(full, item, planIds) : null;
    return upgrade ? [upgrade] : [];
  });
}
