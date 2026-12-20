import { useEffect, useMemo } from "react";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { useGetCharacterQuery } from "../api/wowCharacterApi";
import { useRetryableLoad } from "./useRetryableLoad";
import { characterNameFromSlug } from "../lib/character/characterSlug";
import { isNotFoundError } from "../lib/isNotFoundError";
import { loadRecipeSpells } from "../lib/character/loadRecipeSpells";
import { myProfessionFrom } from "../lib/trainers/myProfessionFrom";
import type { CraftingProfession } from "../types/crafting";
import type { KnownRecipesState } from "../types/dropRecipes/knownRecipesState";

/**
 * The recipes `slug`'s character knows in `profession`, from Blizzard. `onFound` (when given) runs once Blizzard
 * knows the name, so a typo never becomes a "looked up before" chip.
 */
export function useKnownDropRecipes(slug: string | null, profession: CraftingProfession, onFound?: (slug: string) => void): KnownRecipesState {
  // currentData is only ever this slug's answer, so a previous character's recipes never show while the next one loads.
  const { currentData: shown, error, isFetching, refetch } = useGetCharacterQuery(slug ?? skipToken);
  // The recipe id map is read once a character's answer is in: nobody selected, nothing to load.
  const recipeSpells = useRetryableLoad(shown ? loadRecipeSpells : null);
  const foundSlug = shown ? slug : null;
  useEffect(() => {
    if (foundSlug) onFound?.(foundSlug);
  }, [foundSlug, onFound]);
  return useMemo((): KnownRecipesState => {
    if (!slug) return { kind: "none" };
    const characterName = characterNameFromSlug(slug);
    if (shown) {
      if (recipeSpells.status === "loading") return { kind: "loading", characterName };
      if (recipeSpells.status === "error") return { kind: "error", retry: recipeSpells.retry, retrying: recipeSpells.retrying };
      const mine = myProfessionFrom(shown, profession, (recipeId) => recipeSpells.data[String(recipeId)] ?? null);
      if (!mine) return { kind: "not-learned", characterName: [shown.name, shown.surname].filter(Boolean).join(" ") };
      return { kind: "ready", mine };
    }
    if (error) {
      if (isNotFoundError(error)) return { kind: "not-found", characterName };
      return { kind: "error", retry: () => void refetch(), retrying: isFetching };
    }
    return { kind: "loading", characterName };
  }, [slug, shown, profession, error, isFetching, refetch, recipeSpells]);
}
