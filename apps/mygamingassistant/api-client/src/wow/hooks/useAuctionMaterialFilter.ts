import { useCallback } from "react";
import { useWowSearchParams } from "./useWowSearchParams";
import { AUCTION_PROFESSION_PARAM, AUCTION_RECIPE_PARAM } from "../data/auctionHouse/auctionHouseParams";
import { isCraftingProfession } from "../lib/guideProfession";
import { parseRecipeParam } from "../lib/auctionHouse/parseRecipeParam";
import type { AuctionMaterialFilter } from "../types/auctionHouse/auctionMaterialFilter";
import type { CraftingProfession } from "../types/crafting";

/**
 * The Auction house page's "Profession" and "Recipe" filters, in the URL.
 * A new profession drops the recipe. Picking a recipe adds a history entry,
 * so Back returns to the materials list; everything else replaces.
 */
export function useAuctionMaterialFilter(): AuctionMaterialFilter {
  const [params, setParams] = useWowSearchParams();
  const rawProfession = params.get(AUCTION_PROFESSION_PARAM);
  const profession = isCraftingProfession(rawProfession) ? rawProfession : null;
  const recipe = profession ? parseRecipeParam(params.get(AUCTION_RECIPE_PARAM)) : null;

  const setProfession = useCallback(
    (next: CraftingProfession | null) => {
      setParams(
        (prev) => {
          if (next) prev.set(AUCTION_PROFESSION_PARAM, next);
          else prev.delete(AUCTION_PROFESSION_PARAM);
          prev.delete(AUCTION_RECIPE_PARAM);
          return prev;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const setRecipe = useCallback(
    (next: number | null) => {
      setParams(
        (prev) => {
          if (next === null) prev.delete(AUCTION_RECIPE_PARAM);
          else prev.set(AUCTION_RECIPE_PARAM, String(next));
          return prev;
        },
        { replace: next === null },
      );
    },
    [setParams],
  );

  return { profession, recipe, setProfession, setRecipe };
}
