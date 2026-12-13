/** Every way we know to get a recipe, one line each, for this faction and class. Pure. */
import { formatMoney } from "../../gold/goldFarms";
import { RECIPE_PROFESSION_LABELS } from "../../data/recipes/recipesConfig";
import { FACTION } from "../../types/worldMap";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { RecipeEntry } from "../../types/recipes/recipeEntry";

/** Ways named per kind; the recipe's own page has the rest. */
const NAMED = 2;

export function recipeHow(input: AdvisorInput, recipe: RecipeEntry, spell: number | null): string[] {
  const { learn, recipeSources: sources } = recipe;
  const label = RECIPE_PROFESSION_LABELS[recipe.profession];
  const other = input.settings.faction === FACTION.alliance ? FACTION.horde : FACTION.alliance;
  if (recipe.sourceUnknown) return ["Forever added it and where to learn it isn't known yet."];
  if (learn.kind === "trainer") return [`Train it from a ${label} trainer at skill ${learn.skill}.`];
  if (learn.kind === "quest") return [`Reward of the quest ${learn.quests.map((q) => `"${q.title}"`).join(" or ")}.`];
  if (learn.kind === "npc") return [`Learn it from ${learn.npcs.join(" or ")}.`];
  if (learn.kind !== "item") return [];

  const lines: string[] = [];
  for (const reward of input.reputation.rewards) {
    if (reward.side === other || (reward.id !== learn.itemId && (spell === null || reward.teaches?.spellId !== spell))) continue;
    const faction = input.reputation.factions.get(reward.factionId)?.name ?? "a faction";
    lines.push(`Buy it at ${reward.rank} with ${faction}.`);
  }
  const vendors = sources?.vendors.filter((v) => v.faction !== other) ?? [];
  for (const v of vendors.slice(0, NAMED)) lines.push(`Sold by ${v.name} in ${v.zoneName} (${Math.round(v.x)}, ${Math.round(v.y)}).`);
  for (const q of (sources?.quests.filter((q) => q.side !== other) ?? []).slice(0, NAMED)) lines.push(`Reward of the quest "${q.title}".`);
  if (sources?.drop) {
    const [mob] = sources.drop.mobs;
    const [low, high] = sources.drop.levels;
    lines.push(mob ? `Drops from ${mob.name}${mob.spot ? ` in ${mob.spot.zoneName}` : ""}.` : `World drop from level ${low}-${high} enemies.`);
  }
  if (sources?.containers.length) lines.push(`Found in ${sources.containers.slice(0, NAMED).join(" or ")}.`);
  const price = input.prices?.byId.get(learn.itemId);
  if (price) lines.push(`${learn.item} is on the auction house from ${formatMoney(price.minBuyout)}.`);
  return lines.length > 0 ? lines : [`It comes from ${learn.item}; no source for it is listed.`];
}
