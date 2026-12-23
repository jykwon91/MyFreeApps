import type { ProfessionRecipeList } from "./professionRecipeList";
import type { CooldownCraft } from "./cooldownCraft";
import type { QuestDetailSummary } from "./questDetailSummary";
import type { QuestLead } from "./questLead";
import type { TrainerServices } from "../trainers/trainerServices";
import type { RecipeEntry } from "../recipes/recipeEntry";
import type { RecipeSpellFile } from "../../lib/character/loadRecipeSpells";
import type { ReputationData } from "../reputation/reputationData";

/** What `loadAdvisorData` returns. */
export interface AdvisorData {
  recipeBook: readonly RecipeEntry[];
  reputation: ReputationData;
  cooldowns: readonly CooldownCraft[];
  recipeList: ProfessionRecipeList;
  /** Blizzard's recipe id to our recipe spell; loaded with the rest, so the 40 KB file stays out of the route's first bundle. */
  recipeSpells: RecipeSpellFile;
  questDetails: ReadonlyMap<number, QuestDetailSummary>;
  questLeads: readonly QuestLead[];
  services: TrainerServices;
  /** Items with an effect the score can't count, for the character's class. */
  unscoredEffects: ReadonlySet<number>;
}
