import { useEffect, useState } from "react";
import { loadCraftingRecipeFile } from "../crafting/loadCraftingData";
import type { CraftingProfession, CraftRecipe } from "../types/crafting";
import type { RaidPrepItem } from "../types/raidPrep/raidPrepItem";

/** The recipes that make these consumables, by spell id. Empty until they load: the rows still name the profession. */
export function useConsumableRecipes(items: Readonly<Record<string, RaidPrepItem>>): ReadonlyMap<number, CraftRecipe> {
  const [recipes, setRecipes] = useState<ReadonlyMap<number, CraftRecipe>>(new Map());
  useEffect(() => {
    let live = true;
    const professions = new Set<CraftingProfession>(Object.values(items).flatMap((i) => (i.craft ? [i.craft.profession] : [])));
    Promise.all([...professions].map(loadCraftingRecipeFile)).then(
      (files) => live && setRecipes(new Map(files.flatMap((file) => file.recipes.map((r) => [r.spell, r] as const)))),
      (error: unknown) => console.warn("Consumable recipes didn't load", error),
    );
    return () => {
      live = false;
    };
  }, [items]);
  return recipes;
}
