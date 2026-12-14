import type { SimNotComparedCraft } from "../../../types/guild/sim/simNotComparedCraft";
import type { SimUncomparedCraft } from "../../../types/guild/sim/simUncomparedCraft";
import type { ClientItem } from "../../../types/clientItem";
import type { RecipeIndex } from "./indexRecipes";

/**
 * The stored uncompared crafts that one of `crafters` can make, as links, highest item level first. A main
 * hand's one- and two-handed listings of a craft are one.
 */
export function notComparedCrafts(
  crafts: readonly SimUncomparedCraft[],
  index: RecipeIndex,
  crafters: ReadonlySet<string>,
  itemsById: ReadonlyMap<number, ClientItem>,
): SimNotComparedCraft[] {
  const found = new Map<number, SimNotComparedCraft>();
  for (const craft of crafts) {
    if (!craft.crafters.some((slug) => crafters.has(slug))) continue;
    const [made] = (craft.item === null ? index.enchants.get(craft.name) : index.items.get(craft.item)) ?? [];
    if (!made) continue;
    found.set(made.recipe.spell, {
      name: craft.name,
      itemId: craft.item,
      itemLevel: craft.item === null ? null : (itemsById.get(craft.item)?.itemLevel ?? null),
      spell: made.recipe.spell,
      professionId: made.professionId,
    });
  }
  return [...found.values()].sort((a, b) => (b.itemLevel ?? 0) - (a.itemLevel ?? 0) || a.name.localeCompare(b.name));
}
