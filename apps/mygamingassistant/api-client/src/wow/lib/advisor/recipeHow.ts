/** Every way we know to get a recipe, one line each, for this faction and class. Pure. */
import { formatMoney } from "../../gold/goldFarms";
import { RECIPE_PROFESSION_LABELS } from "../../data/recipes/recipesConfig";
import { FACTION } from "../../types/worldMap";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { AdviceLine } from "../../types/advisor/adviceLine";
import type { RecipeEntry } from "../../types/recipes/recipeEntry";

/** Ways named per kind; the recipe's own page has the rest. */
const NAMED = 2;

export function recipeHow(input: AdvisorInput, recipe: RecipeEntry, spell: number | null): AdviceLine[] {
  const { learn, recipeSources: sources } = recipe;
  const label = RECIPE_PROFESSION_LABELS[recipe.profession];
  const other = input.settings.faction === FACTION.alliance ? FACTION.horde : FACTION.alliance;
  if (recipe.sourceUnknown) return [{ text: "Forever added it and where to learn it isn't known yet." }];
  if (learn.kind === "trainer") return [{ text: `Train it from a ${label} trainer at skill ${learn.skill}.` }];
  if (learn.kind === "quest") return [{ text: `Reward of the quest ${learn.quests.map((q) => `"${q.title}"`).join(" or ")}.` }];
  if (learn.kind === "npc") return [{ text: `Learn it from ${learn.npcs.join(" or ")}.` }];
  if (learn.kind !== "item") return [];

  const lines: AdviceLine[] = [];
  for (const reward of input.reputation.rewards) {
    if (reward.side === other || (reward.id !== learn.itemId && (spell === null || reward.teaches?.spellId !== spell))) continue;
    const faction = input.reputation.factions.get(reward.factionId)?.name ?? "a faction";
    lines.push({ text: `Buy it at ${reward.rank} with ${faction}.` });
  }
  const vendors = sources?.vendors.filter((v) => v.faction !== other) ?? [];
  for (const v of vendors.slice(0, NAMED)) lines.push({ text: `Sold by ${v.name}`, spot: { zoneId: v.zoneId, zoneName: v.zoneName, subzone: v.subzone, x: Math.round(v.x), y: Math.round(v.y) } });
  for (const q of (sources?.quests.filter((q) => q.side !== other) ?? []).slice(0, NAMED)) lines.push({ text: `Reward of the quest "${q.title}".` });
  if (sources?.drop) {
    const [mob] = sources.drop.mobs;
    const [low, high] = sources.drop.levels;
    lines.push(mob ? { text: `Drops from ${mob.name}`, spot: mob.spot ?? undefined } : { text: `World drop from level ${low}-${high} enemies.` });
  }
  if (sources?.containers.length) lines.push({ text: `Found in ${sources.containers.slice(0, NAMED).join(" or ")}.` });
  const price = input.prices?.byId.get(learn.itemId);
  if (price) lines.push({ text: `On the auction house from ${formatMoney(price.minBuyout)}`, refs: [{ kind: "item", id: learn.itemId, name: learn.item }] });
  return lines.length > 0 ? lines : [{ text: "No source is listed for the item that teaches it", refs: [{ kind: "item", id: learn.itemId, name: learn.item }] }];
}
