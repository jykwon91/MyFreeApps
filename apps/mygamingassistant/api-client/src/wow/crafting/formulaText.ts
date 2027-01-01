import { classicTeacherText } from "./learnText";
import { matSummary } from "./matSources";
import { hasSources } from "../food/recipeSources";
import type { CraftRecipe } from "../types/crafting";
import type { CraftPlace } from "../types/craftPlace";

/** "Skill 110 · Sold by Dalria, Astranaar (limited, 1)" / "About skill 285 · Quest: Sacred Cloth (Classic)" — or that nobody knows where yet. */
export function formulaLearnLine(recipe: CraftRecipe, place: CraftPlace): string {
  const { learn } = recipe;
  if (learn.source === "quest" || learn.source === "npc") return `About skill ${recipe.yellow} · ${classicTeacherText(learn)}`;
  if (learn.source !== "item") return "";
  const skill = learn.estimated ? `About skill ${learn.skill}` : `Skill ${learn.skill}`;
  const sources = place.sources.recipe(learn.itemId);
  if (!hasSources(sources)) return `${skill} · Where it's sold isn't known yet`;
  return `${skill} · ${matSummary({ sources, madeBy: null }, place)}`;
}

/** The Pattern / Formula item's name when the recipe is learned from one; else the recipe's. */
export function formulaName(recipe: CraftRecipe): string {
  if (recipe.learn.source !== "item") return recipe.name;
  return recipe.learn.item;
}
