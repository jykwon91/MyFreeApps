import type { ProfessionRecipeList } from "./professionRecipeList";
import type { CooldownCraft } from "./cooldownCraft";
import type { QuestDetailSummary } from "./questDetailSummary";
import type { QuestLead } from "./questLead";
import type { TrainerServices } from "../trainers/trainerServices";
import type { RecipeEntry } from "../recipes/recipeEntry";
import type { RecipeSpellFile } from "../character/recipeSpellFile";
import type { ReputationData } from "../reputation/reputationData";

/** What `loadAdvisorData` returns. */
export interface AdvisorData {
  recipeBook: readonly RecipeEntry[];
  reputation: ReputationData;
  cooldowns: readonly CooldownCraft[];
  recipeList: ProfessionRecipeList;
  /** Blizzard's recipe id to our recipe spell; only loaded with the rest of the Advisor's data, when the screen opens. */
  recipeSpells: RecipeSpellFile;
  questDetails: ReadonlyMap<number, QuestDetailSummary>;
  questLeads: readonly QuestLead[];
  services: TrainerServices;
  /** Items with an effect the score can't count, for the character's class. */
  unscoredEffects: ReadonlySet<number>;
}
