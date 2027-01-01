/** The files the checks need beyond the pre-raid plan, each in its own chunk. */
import { loadRecipeBook } from "../recipes/loadRecipeBook";
import { loadRecipeSpells } from "../character/loadRecipeSpells";
import { loadReputation } from "../reputation/loadReputation";
import { loadQuestDetail } from "../quests/loadQuestDetail";
import { loadQuestLeads } from "./loadQuestLeads";
import { loadTrainerServices } from "../trainers/loadTrainerServices";
import { preBisQuestStep } from "../preBis/preBisQuestSteps";
import { PRE_BIS_PROOF } from "../../data/preBis/preBisProofTags";
import { questUpgrades, type QuestUpgradeInput } from "./questUpgrades";
import { unscoredEffects } from "./unscoredEffects";
import { PRE_RAID_LEVEL } from "../../data/gear/gearPageConfig";
import type { ItemEffectEntry } from "../../types/lootAddon/itemEffectEntry";
import type { AdvisorData } from "../../types/advisor/advisorData";
import type { ApiQuest } from "../../types/advisor/apiQuest";
import type { ProfessionRecipeList } from "../../types/advisor/professionRecipeList";
import type { QuestDetailSummary } from "../../types/advisor/questDetailSummary";

type ItemEffects = Readonly<Record<string, readonly ItemEffectEntry[]>>;

export async function loadAdvisorData(input: QuestUpgradeInput): Promise<AdvisorData> {
  const { faction, classId } = input.settings;
  const [recipeBook, recipeSpells, reputation, crafts, rewards, recipes, details, services, effects] = await Promise.all([
    loadRecipeBook(),
    loadRecipeSpells(),
    loadReputation(),
    import("../../data/advisor/cooldownCrafts.json"),
    import("../../data/advisor/questRewards.json"),
    import("../../data/advisor/professionRecipes.json"),
    Promise.all((input.quests ?? []).map(async ({ id }) => ({ id, ...(await loadQuestDetail(id)) }))),
    loadTrainerServices(),
    import("../../data/lootAddon/itemEffects.json"),
  ]);
  const apiQuests = rewards.default.quests as unknown as ApiQuest[];
  const questLeads = await loadQuestLeads(questUpgrades(input, apiQuests), { faction, classId, level: PRE_RAID_LEVEL }, apiQuests);
  const questDetails = new Map<number, QuestDetailSummary>(
    details.map(({ id, quest }) => [
      id,
      {
        needs: quest ? quest.objectives.filter((o) => o.kind === "item").map((o) => o.id) : [],
        step: quest ? preBisQuestStep(quest, faction, () => null, PRE_BIS_PROOF.questSteps) : null,
      },
    ]),
  );
  return { recipeList: recipes.default.professions as unknown as ProfessionRecipeList, recipeSpells, recipeBook, reputation, cooldowns: crafts.default.crafts, questDetails, questLeads, services, unscoredEffects: unscoredEffects(effects.default.items as unknown as ItemEffects, classId) };
}
