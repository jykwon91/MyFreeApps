import { FARM_TEXT } from "../../data/farm/farmConfig";
import { RECIPE_PROFESSION_LABELS } from "../../data/recipes/recipesConfig";
import { canFarm, FARM_LEVELS_ABOVE, levelRange } from "../../food/recipeSources";
import type { FarmCraft } from "../../types/farm/farmCraft";
import type { FarmDrop } from "../../types/farm/farmDrop";
import type { FarmMaterial } from "../../types/farm/farmMaterial";
import type { FarmMob } from "../../types/farm/farmMob";
import type { RecipeEntry } from "../../types/recipes/recipeEntry";
import { killsFor, otherCountsText } from "./farmRowNotes";

/** "Tailoring 300": the profession and the skill that learns the recipe. */
export function farmRecipeSkillText(entry: Pick<RecipeEntry, "profession" | "skill">): string {
  return `${RECIPE_PROFESSION_LABELS[entry.profession]} ${entry.skill}`;
}

/** The line under the page's title: which recipe the materials are for. */
export function farmSubtitle(entry: Pick<RecipeEntry, "name" | "profession" | "skill"> | null): string {
  return entry ? `${entry.name} · ${farmRecipeSkillText(entry)}` : FARM_TEXT.subtitleNone;
}

/** "Need 1,200". */
export function farmNeedText(need: number): string {
  return `Need ${need.toLocaleString("en-US")}`;
}

/** A material's name and how many one craft takes: "Rune Thread ×2". */
export function farmChipLabel({ name, need }: Pick<FarmMaterial, "name" | "need">): string {
  return `${name} ×${need.toLocaleString("en-US")}`;
}

/** "Needed for Bolt of Runecloth and Robe"; "" when nothing it makes needs it. */
export function farmNeededText({ neededFor, direct }: Pick<FarmMaterial, "neededFor" | "direct">): string {
  return neededFor.length ? `${direct ? "Also needed" : "Needed"} for ${neededFor.join(" and ")}` : "";
}

/** Who can craft a material. */
export function farmCraftLead({ own, profession }: Pick<FarmCraft, "own" | "profession">): string {
  if (own) return "You can make it yourself";
  return profession ? `${profession} makes it` : "It can be crafted";
}

/** " (makes 3)" when one craft gives more than one; "" otherwise. */
export function farmCraftMakes({ count }: Pick<FarmCraft, "count">): string {
  return count > 1 ? ` (makes ${count})` : "";
}

/** "Transmute: Air to Fire" when the recipe has a name of its own; "" when it is the material's. */
export function farmCraftRecipeName(material: Pick<FarmMaterial, "name">, { recipe }: Pick<FarmCraft, "recipe">): string {
  return recipe && recipe !== material.name ? recipe : "";
}

/** "Transmute: Air to Fire: " before the ingredients; "" when the recipe has no name of its own. */
export function farmCraftRecipePrefix(material: Pick<FarmMaterial, "name">, craft: Pick<FarmCraft, "recipe">): string {
  const name = farmCraftRecipeName(material, craft);
  return name ? `${name}: ` : "";
}

/** The mobs worth farming, less the ones too high for the player when only the fitting ones are asked for. */
export function farmFitMobs(mobs: readonly FarmMob[], level: number | null, fitsOnly: boolean): readonly FarmMob[] {
  return fitsOnly && level !== null ? mobs.filter((m) => canFarm(m, level)) : mobs;
}

/** What is said when no ranked mob is low enough: the level the first one opens up at. */
export function farmNoneFitText(drop: Pick<FarmDrop, "mobs">, level: number | null): string {
  const from = Math.min(...drop.mobs.map((m) => m.maxLevel)) - FARM_LEVELS_ABOVE;
  return `You can't farm any of these at level ${level} yet. The first one opens up at level ${from}.`;
}

/** How many kills the first mob takes. */
export function farmRankedIntro(need: number, best: Pick<FarmMob, "chance">): string {
  return `${FARM_TEXT.mobsOrder} At ${best.chance}%, ${need} takes about ${killsFor(need, best.chance).toLocaleString("en-US")} kills of the first one, or fewer when one kill gives more than one.`;
}

/** "3 more mobs drop it at lower chances." */
export function farmLowerText(lower: number): string {
  return lower === 1 ? "1 more mob drops it at a lower chance." : `${lower} more mobs drop it at lower chances.`;
}

/** "The likeliest 5:" when more mobs are left out than are listed; "" otherwise. */
export function farmLikeliestText(drop: Pick<FarmDrop, "others" | "otherCounts">): string {
  const counted = Object.values(drop.otherCounts).reduce((sum, n) => sum + (n ?? 0), 0);
  return counted > drop.others.length && drop.others.length > 0 ? `The likeliest ${drop.others.length}:` : "";
}

/** What the "Not in the ranking" line says: the mobs left out, by reason, and how many are inside. */
export function farmLeftOutSummary(drop: Pick<FarmDrop, "otherCounts" | "instance" | "instanceMore">): string {
  const inside = drop.instance.length + drop.instanceMore;
  return [otherCountsText(drop.otherCounts), inside ? `${inside} in dungeons and raids` : ""].filter(Boolean).join(", ");
}

/** "2 summoned, scripted or event mobs with no fixed spawn can also drop it."; "" when none. */
export function farmUnplacedText(unplaced: number): string {
  if (!unplaced) return "";
  const mobs = unplaced === 1 ? "1 summoned, scripted or event mob" : `${unplaced} summoned, scripted or event mobs`;
  return `${mobs} with no fixed spawn can also drop it.`;
}

/** "It's also in shared world-drop loot on mobs level 10 to 20. The chances above already count that."; "" when it isn't. */
export function farmWorldText(world: FarmDrop["world"]): string {
  return world ? `It's also in shared world-drop loot on mobs ${levelRange(world)}. The chances above already count that.` : "";
}
