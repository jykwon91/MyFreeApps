import { CLASS_PROFICIENCIES } from "../../data/gear/classProficiencies";
import { PRE_BIS_CHOICES_PER_SLOT } from "../../data/preBis/preBisConfig";
import { ENCHANT_PICKS, WIZARD_OIL_SPELLS } from "../../data/preBis/preBisEnchants";
import { loadCraftingData } from "../../crafting/loadCraftingData";
import { rankPreRaid } from "../../gear/rankGear";
import { resolveWeights } from "../../scoring/resolveWeights";
import { formulaOf } from "./formulaOf";
import { isPreRaidWay } from "./itemWays";
import { loadPreBisSlots } from "./loadPreBisSlots";
import { preBisEnchantSlots, type ScoredRecipe } from "./preBisEnchantSlots";
import type { ClientItem } from "../../types/clientItem";
import type { GearData } from "../../types/gearData";
import type { GearSettings } from "../../types/gearSettings";
import type { PreBisEnchant } from "../../types/preBis/preBisEnchant";
import type { PreBisPlan } from "../../types/preBis/preBisPlan";

/** Builds the plan for one class, spec and faction from the item, quest, reputation, crafting and World Map data. */
export async function loadPreBisPlan(items: readonly ClientItem[], gear: GearData, settings: GearSettings): Promise<PreBisPlan> {
  const ranking = rankPreRaid(items, gear, { ...settings, includePvp: false }, undefined, PRE_BIS_CHOICES_PER_SLOT);
  const [{ recipeWays, ...found }, enchanting] = await Promise.all([loadPreBisSlots(ranking, settings), loadCraftingData("enchanting")]);
  const enchantOf = async ({ recipe, score }: ScoredRecipe): Promise<PreBisEnchant> => {
    const formula = formulaOf(recipe.learn);
    return { recipe, score, formulaWays: formula ? await recipeWays("enchanting", formula.itemId) : [] };
  };
  // A formula every known source of which is a raid can't be had before raiding.
  const raidSpells = new Set<number>();
  await Promise.all(
    ENCHANT_PICKS.map(async ({ spell }) => {
      const recipe = enchanting.recipes.get(spell);
      const formula = recipe && formulaOf(recipe.learn);
      if (!formula) return;
      const found = await recipeWays("enchanting", formula.itemId);
      if (found.length > 0 && !found.some(isPreRaidWay)) raidSpells.add(spell);
    }),
  );
  const { weights } = resolveWeights({ classId: settings.classId, specId: settings.specId, bracket: "level60", currentHitPct: null });
  const enchants = await Promise.all(
    preBisEnchantSlots(enchanting.file.recipes, weights, raidSpells, CLASS_PROFICIENCIES[settings.classId].shield).map(async ({ slot, best, cheaper, raidOnly }) => ({
      slot,
      best: await enchantOf(best),
      cheaper: cheaper ? await enchantOf(cheaper) : null,
      raidOnlyName: raidOnly?.recipe.name ?? null,
    })),
  );
  const casts = (weights.stats.spell_damage ?? 0) + (weights.stats.spell_power ?? 0) > 0;
  const oilRecipes = WIZARD_OIL_SPELLS.flatMap((spell) => enchanting.recipes.get(spell) ?? []);
  const oils = casts ? await Promise.all(oilRecipes.map((recipe) => enchantOf({ recipe, score: 0 }))) : [];

  return { ...found, enchants, oils };
}
