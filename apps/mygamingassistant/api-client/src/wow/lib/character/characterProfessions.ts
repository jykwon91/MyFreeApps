import { formatCount } from "./formatCount";
import {
  NO_PROFESSIONS_NOTE,
  NO_PROFESSIONS_SUMMARY,
  PROFESSIONS_FAILED_NOTE,
  PROFESSIONS_FAILED_SUMMARY,
} from "../../data/character/characterProfessionsConfig";
import { PROFESSION_PARAM, type GuideProfession } from "../../data/professions/professionPicker";
import { PROFESSION_SKILL_LINES } from "../../data/professions/professionSkillLines";
import { skillColors } from "../../crafting/craftRoute";
import { SKILL_PARAM } from "../professions/savedSkill";
import { CRAFTING_PROFESSION, type CraftingProfession, type CraftRecipe } from "../../types/crafting";
import type { CharacterProfession } from "../../types/character/characterProfession";
import type { CharacterProfessions } from "../../types/character/characterProfessions";
import type { RecipeColors } from "../../types/character/recipeColors";
import type { CharacterRecipe } from "../../types/character/characterRecipe";
import type { KnownRecipeGroup } from "../../types/character/knownRecipeGroup";
import { SKILL_COLOR_STYLE } from "../../data/professions/gathering/skillColorStyle";
import { SKILL_COLOR, type SkillColor } from "../../types/gathering/skillColor";
import { nodeColor } from "../../gathering/nodeColors";

const GUIDE_BY_SKILL_LINE: ReadonlyMap<number, GuideProfession> = new Map(
  (Object.entries(PROFESSION_SKILL_LINES) as [GuideProfession, number][]).map(([guide, line]) => [line, guide]),
);

const CRAFTING: ReadonlySet<string> = new Set(Object.values(CRAFTING_PROFESSION));

const COLOR_ORDER: readonly SkillColor[] = [SKILL_COLOR.orange, SKILL_COLOR.yellow, SKILL_COLOR.green, SKILL_COLOR.grey];

/** Our guide for a Blizzard profession id (the client's SkillLine id), or null for one we have no guide for. */
export function guideProfession(professionId: number): GuideProfession | null {
  return GUIDE_BY_SKILL_LINE.get(professionId) ?? null;
}

/** The crafting profession whose recipe file can colour this guide's recipes, or null. */
export function craftingProfession(guide: GuideProfession | null): CraftingProfession | null {
  if (guide === null || !CRAFTING.has(guide)) return null;
  return guide as CraftingProfession;
}

/** A recipe's colour at this skill, as the game's profession window shows it. */
export function recipeColorAt(recipe: Pick<CraftRecipe, "yellow" | "grey">, skill: number): SkillColor {
  return nodeColor({ orange: 0, ...skillColors(recipe) }, skill);
}

function byName(a: CharacterRecipe, b: CharacterRecipe): number {
  return a.name.localeCompare(b.name);
}

/**
 * The known recipes grouped by colour at `skill` (orange first), each group
 * alphabetical. `colors` is keyed by Blizzard recipe id. Recipes it doesn't have
 * (and spells that aren't crafts, like Disenchant) go in a last uncoloured group.
 * No colors = one uncoloured group.
 */
export function groupKnownRecipes(
  recipes: readonly CharacterRecipe[],
  skill: number,
  colors: RecipeColors | null,
): KnownRecipeGroup[] {
  const byColor = new Map<SkillColor, CharacterRecipe[]>();
  const other: CharacterRecipe[] = [];
  for (const recipe of recipes) {
    const skills = colors?.[String(recipe.id)];
    if (!skills) {
      other.push(recipe);
      continue;
    }
    const color = recipeColorAt({ yellow: skills[0], grey: skills[1] }, skill);
    byColor.set(color, [...(byColor.get(color) ?? []), recipe]);
  }
  const groups: KnownRecipeGroup[] = COLOR_ORDER.filter((color) => byColor.has(color)).map((color) => ({
    color,
    recipes: [...(byColor.get(color) ?? [])].sort(byName),
  }));
  if (other.length > 0) groups.push({ color: null, recipes: [...other].sort(byName) });
  return groups;
}

/** The profession's guide on our Professions page. */
export function professionHref(guide: GuideProfession): string {
  return `/wow-forever/professions?${PROFESSION_PARAM}=${guide}`;
}

/** The profession's guide on our Professions page, opened at the character's skill when the guide follows one. */
export function professionGuideHref(guide: GuideProfession, skill: number): string {
  const base = professionHref(guide);
  if (craftingProfession(guide) === null) return base;
  return `${base}&${SKILL_PARAM}=${skill}`;
}

/** Why the section shows a note instead of professions, or null when there are some. */
export function characterProfessionsNote(professions: CharacterProfessions | null): string | null {
  if (professions === null) return PROFESSIONS_FAILED_NOTE;
  if (professions.primaries.length + professions.secondaries.length === 0) return NO_PROFESSIONS_NOTE;
  return null;
}

/** The closed section's line: "Tailoring 225 · Enchanting 210", main professions first. */
export function professionsSummary(professions: CharacterProfessions | null): string {
  if (professions === null) return PROFESSIONS_FAILED_SUMMARY;
  const learned = [...professions.primaries, ...professions.secondaries];
  if (learned.length === 0) return NO_PROFESSIONS_SUMMARY;
  return learned.map((profession) => `${profession.name} ${profession.skill}`).join(" · ");
}

/** A profession's card opens only when there's more than one entry to list (Fishing knows just "Fishing"). */
export function hasRecipeList(recipes: readonly CharacterRecipe[]): boolean {
  return recipes.length > 1;
}

/** "38 recipes known" / "1 recipe known". */
export function formatRecipeCount(count: number): string {
  return `${formatCount(count, "recipe", "recipes")} known`;
}

/** How far the skill is toward its rank's cap, 0-100, for the bar. */
export function skillPercent(skill: number, maxSkill: number): number {
  if (maxSkill <= 0) return 0;
  return Math.min(100, (skill / maxSkill) * 100);
}

/** The uncoloured group's heading: "Other" beside coloured groups, "Known recipes" when it is the only list. */
export function otherRecipesLabel(coloured: boolean): string {
  return coloured ? "Other" : "Known recipes";
}

/** "204 / 225": the skill out of its rank's cap. */
export function formatSkill(profession: Pick<CharacterProfession, "skill" | "max_skill">): string {
  return `${profession.skill} / ${profession.max_skill}`;
}

/** A recipe group's heading: the colour's word and how many ("Orange · 12"), or the uncoloured group's label. */
export function recipeGroupHeading(group: KnownRecipeGroup, otherLabel: string): string {
  const label = group.color ? SKILL_COLOR_STYLE[group.color].label : otherLabel;
  return `${label} · ${group.recipes.length}`;
}
