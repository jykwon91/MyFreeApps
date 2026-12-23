/**
 * Recipes the character doesn't know, from Blizzard's list for each of their professions: pre-raid items for
 * their class first, then what sells for more than it costs; the rest counted and named. Pure.
 */
import { PRE_BIS_PROOF } from "../../data/preBis/preBisProofTags";
import { RECIPES_LISTED, RECIPE_FLAGS_PER_PROFESSION } from "../../data/advisor/advisorConfig";
import { formatMoney } from "../../gold/goldFarms";
import { RECIPE_PROFESSION_LABELS } from "../../data/recipes/recipesConfig";
import { allProfessions, knownRecipeNames, knownSpells, professionOf } from "./characterFacts";
import { craftProfit } from "./craftProfit";
import { recipeHow } from "./recipeHow";
import { materialLines } from "./materialLines";
import { professionOfLine } from "./trainerLines";
import { recipeSpellIn } from "../character/recipeSpellIn";
import { upgradePlanIds } from "./wornGear";
import type { AdviceFlag } from "../../types/advisor/adviceFlag";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { CheckResult } from "../../types/advisor/checkResult";
import type { CharacterProfession } from "../../types/character/characterProfession";
import type { RecipeEntry } from "../../types/recipes/recipeEntry";

/** The crafting and Cooking recipe entries of one of the character's professions they don't know, as Blizzard lists them. */
function missingIn(input: AdvisorInput, profession: CharacterProfession): { recipes: RecipeEntry[]; unmatched: number } {
  const listed = input.recipeList[String(profession.id)] ?? [];
  const known = knownSpells(input);
  const knownNames = knownRecipeNames(input.character);
  const listedIds = new Set(listed.map(([id]) => id));
  const listedSpells = new Set(listed.flatMap(([id]) => recipeSpellIn(input.recipeSpells, id) ?? []));
  const listedNames = new Set(listed.map(([, name]) => name.toLowerCase()));
  const mine = input.recipeBook.filter((r) => professionOf(input.character, r.profession)?.id === profession.id);
  const spellOf = (r: RecipeEntry) => Number(r.key.split(":")[1]);
  // Cooking's entries are keyed by food, not spell, so they're matched by name.
  const there = (r: RecipeEntry) => (r.profession === "cooking" ? listedNames.has(r.name.toLowerCase()) : listedSpells.has(spellOf(r)));
  const have = (r: RecipeEntry) => (r.profession !== "cooking" && known.has(spellOf(r))) || knownNames.has(r.name.toLowerCase());
  const recipes = mine.filter((r) => there(r) && !have(r) && r.learn.kind !== "start");
  const covered = new Set(mine.map((r) => r.name.toLowerCase()));
  const spells = new Set(mine.map(spellOf));
  const unmatched = listed.filter(([id, name]) => {
    const spell = recipeSpellIn(input.recipeSpells, id);
    return !covered.has(name.toLowerCase()) && (spell === null || !spells.has(spell));
  }).length;
  return { recipes, unmatched: listedIds.size > 0 ? unmatched : 0 };
}

interface Ranked {
  recipe: RecipeEntry;
  preBis: boolean;
  profit: number | null;
}

function skillNote(profession: CharacterProfession, recipe: RecipeEntry): string {
  return profession.skill < recipe.skill
    ? `It needs ${profession.name} ${recipe.skill}; you're at ${profession.skill}.`
    : `Your ${profession.name} (${profession.skill}) is high enough.`;
}

function flagFor(input: AdvisorInput, profession: CharacterProfession, { recipe, preBis, profit }: Ranked): AdviceFlag {
  const spell = recipe.profession === "cooking" ? null : Number(recipe.key.split(":")[1]);
  const label = RECIPE_PROFESSION_LABELS[recipe.profession];
  const sells = profit !== null && profit > 0;
  const why = [
    ...(preBis ? ["It makes a pre-raid item for your class."] : []),
    ...(sells ? [`Each one sells for about ${formatMoney(profit)} more than its materials.`] : []),
  ].join(" ");
  return {
    id: `recipe:${recipe.key}`,
    kind: "recipe",
    group: "recipes",
    icon: recipe.makes ? { kind: "item", itemId: recipe.makes.id } : { kind: "spell", spell: spell ?? 0 },
    title: `Learn ${recipe.name} (${label})`,
    why: [why, recipe.makes ? "" : (recipe.effect ?? "What it does isn't in our data.")].filter(Boolean).join(" "),
    gets: recipe.makes ? { label: "It makes", itemId: recipe.makes.id, name: recipe.makes.name, item: input.items.get(recipe.makes.id) } : undefined,
    steps: [
      { text: "The recipe", refs: [{ kind: "recipe", profession: recipe.profession, spell, name: recipe.name }] },
      ...recipeHow(input, recipe, spell),
      ...materialLines(input, recipe.reagents),
      { text: skillNote(profession, recipe) },
    ],
    evidence: [
      `Blizzard lists it for ${label} and it isn't in your known recipes.`,
      ...(recipe.spec ? [`Only a ${recipe.spec} can learn it.`] : []),
      ...(sells ? ["One craft's profit at today's prices: it says nothing about how many will sell."] : []),
    ],
    links: [],
    sources: ["character", "prices"],
    value: sells ? profit : 0,
    first: preBis,
    proof: recipe.sourceUnknown ? undefined : PRE_BIS_PROOF.recipeSource,
  };
}

/** Pre-raid first, then recipes learnable now, then the bigger profit. */
function byUse(profession: CharacterProfession) {
  return (a: Ranked, b: Ranked) =>
    Number(b.preBis) - Number(a.preBis) ||
    Number(a.recipe.skill > profession.skill) - Number(b.recipe.skill > profession.skill) ||
    (b.profit ?? 0) - (a.profit ?? 0);
}

export function recipeFlags(input: AdvisorInput): CheckResult {
  const result: CheckResult = { flags: [], unknowns: [] };
  if (!input.character.professions) return { flags: [], unknowns: [{ id: "recipes", title: "Missing recipes", reason: "Blizzard didn't send your professions." }] };
  const planIds = upgradePlanIds(input);
  const have = new Set(input.character.items.map((i) => i.item_id));
  // A cooldown craft has its own flag, under gold.
  const cooldowns = new Set(input.cooldowns.map((c) => c.spell));

  for (const profession of allProfessions(input.character)) {
    if (!input.recipeList[String(profession.id)]) continue;
    if (profession.recipes.length === 0 && profession.skill > 1) {
      result.unknowns.push({ id: `recipes:${profession.id}`, title: `Missing ${profession.name} recipes`, reason: "Blizzard sent none of your known recipes." });
      continue;
    }
    const { recipes, unmatched } = missingIn(input, profession);
    const ranked = recipes
      .filter((r) => r.profession === "cooking" || !cooldowns.has(Number(r.key.split(":")[1])))
      .map((recipe) => {
        const made = recipe.makes;
        const money = made ? craftProfit(input, made, recipe.reagents) : null;
        const preBis = made !== null && planIds.has(made.id) && !have.has(made.id);
        return { recipe, preBis, profit: money === null || typeof money === "string" ? null : money.profit };
      });
    const useful = ranked.filter((r) => r.preBis || (r.profit !== null && r.profit > 0)).sort(byUse(profession));
    const shown = useful.slice(0, Math.max(RECIPE_FLAGS_PER_PROFESSION, useful.filter((r) => r.preBis).length));
    result.flags.push(...shown.map((r) => flagFor(input, profession, r)));

    const flagged = new Set(shown.map((r) => r.recipe.key));
    const rest = ranked.filter((r) => !flagged.has(r.recipe.key)).sort((a, b) => a.recipe.skill - b.recipe.skill);
    if (rest.length === 0 && unmatched === 0) continue;
    // Each faction has its own recipe under one name (Faction Banner).
    const distinct = [...new Map(rest.map((r) => [`${r.recipe.name} (${r.recipe.skill})`, r.recipe])).values()];
    const names = distinct.slice(0, RECIPES_LISTED).map((recipe) => ({
      skill: `Skill ${recipe.skill}`,
      ref: {
        kind: "recipe" as const,
        profession: recipe.profession,
        spell: recipe.profession === "cooking" ? null : Number(recipe.key.split(":")[1]),
        name: recipe.name,
      },
    }));
    result.flags.push({
      id: `recipes:${profession.id}`,
      kind: "recipe",
      group: "recipes",
      icon: { kind: "profession", profession: professionOfLine(profession.id) ?? "firstaid" },
      title: `${distinct.length} more ${profession.name} recipe${distinct.length === 1 ? "" : "s"} you don't know`,
      why: "No pre-raid item for you and no clear profit at today's prices.",
      steps: [{ text: "Open a recipe to see how to get it." }],
      more: {
        title: "The recipes",
        lines: [
          ...names.map((name) => ({ text: name.skill, refs: [name.ref] })),
          ...(distinct.length > names.length ? [{ text: `and ${distinct.length - names.length} more.` }] : []),
        ],
      },
      evidence: unmatched > 0 ? [`Blizzard also lists ${unmatched} that our data has no details for.`] : [],
      links: [{ label: `${profession.name} recipes`, to: `/wow-forever/recipes?p=${professionKey(recipes, profession)}` }],
      sources: ["character", "prices"],
      value: -1,
    });
  }
  return result;
}

function professionKey(recipes: readonly RecipeEntry[], profession: CharacterProfession): string {
  return recipes[0]?.profession ?? profession.name.toLowerCase().replace(" ", "");
}
