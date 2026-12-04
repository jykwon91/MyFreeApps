import CraftedPrices from "@/games/wow-forever/components/itemPages/CraftedPrices";
import PriceStatus from "@/games/wow-forever/components/prices/PriceStatus";
import ItemCountList from "@/games/wow-forever/components/shared/ItemCountList";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";

/** What one craft costs at auction prices: each material's price, their total, and the made item and recipe item beside it. */
export default function RecipeCraftCost({ entry }: { entry: RecipeEntry }) {
  const pattern = entry.learn.kind === "item" ? { id: entry.learn.itemId, name: entry.learn.item } : null;
  return (
    <div className="space-y-1.5" data-testid="recipe-craft-cost">
      <PriceStatus withoutPrices="showing the recipe without prices" />
      <p className="text-xs text-muted-foreground">
        <ItemCountList items={entry.reagents} countMark=" ×" priced />
      </p>
      <CraftedPrices reagents={entry.reagents} itemId={entry.makes?.id ?? null} made={entry.makes?.count ?? 1} pattern={pattern} />
    </div>
  );
}
