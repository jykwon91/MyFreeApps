import { useEffect, useState } from "react";
import { loadConsumableRecipes } from "../lib/raidPrep/loadConsumableRecipes";
import type { CraftRecipe } from "../types/crafting";
import type { RaidPrepItem } from "../types/raidPrep/raidPrepItem";

/** The recipes that make these consumables, by spell id. Empty until they load: the rows still name the profession. */
export function useConsumableRecipes(items: Readonly<Record<string, RaidPrepItem>>): ReadonlyMap<number, CraftRecipe> {
  const [recipes, setRecipes] = useState<ReadonlyMap<number, CraftRecipe>>(new Map());
  useEffect(() => {
    let live = true;
    loadConsumableRecipes(items).then(
      (loaded) => live && setRecipes(loaded),
      (error: unknown) => console.warn("Consumable recipes didn't load", error),
    );
    return () => {
      live = false;
    };
  }, [items]);
  return recipes;
}
