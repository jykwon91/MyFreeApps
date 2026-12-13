import { ENCHANT_PICKS, ENCHANT_SLOTS } from "../../data/preBis/preBisEnchants";
import type { StatWeights } from "../../data/weights/statWeights";
import type { StatKey } from "../../data/statKeys";
import type { CraftRecipe } from "../../types/crafting";
import type { PreBisEnchantPick } from "../../types/preBis/preBisEnchantPick";

export function enchantScore(pick: PreBisEnchantPick, weights: StatWeights): number {
  return Object.entries(pick.stats).reduce((sum, [stat, value]) => sum + value * (weights.stats[stat as StatKey] ?? 0), 0);
}

export interface ScoredRecipe {
  recipe: CraftRecipe;
  score: number;
}

export interface EnchantChoice {
  slot: string;
  best: ScoredRecipe;
  cheaper: ScoredRecipe | null;
  /** A stronger one left out because its formula only comes from raids. */
  raidOnly: ScoredRecipe | null;
}

/**
 * Per enchantable slot, the best-scoring enchant for these weights whose
 * recipe isn't raid-only, and a cheaper one. Slots nothing scores on are left out.
 */
export function preBisEnchantSlots(recipes: readonly CraftRecipe[], weights: StatWeights, raidSpells: ReadonlySet<number>, shield: boolean): EnchantChoice[] {
  const bySpell = new Map(recipes.map((r) => [r.spell, r]));
  return ENCHANT_SLOTS.filter((slot) => shield || slot !== "Shield").flatMap((slot) => {
    const ranked = ENCHANT_PICKS.filter((p) => p.slot === slot)
      .flatMap((pick) => {
        const recipe = bySpell.get(pick.spell);
        const score = enchantScore(pick, weights);
        return recipe && score > 0 ? [{ recipe, score }] : [];
      })
      .sort((a, b) => b.score - a.score);
    const [best, ...rest] = ranked.filter((r) => !raidSpells.has(r.recipe.spell));
    if (!best) return [];
    const trainer = rest.find((r) => r.recipe.learn.source === "trainer");
    const cheaper = best.recipe.learn.source === "trainer" ? null : (trainer ?? rest[0] ?? null);
    const [top] = ranked;
    return [{ slot, best, cheaper, raidOnly: top.score > best.score ? top : null }];
  });
}
