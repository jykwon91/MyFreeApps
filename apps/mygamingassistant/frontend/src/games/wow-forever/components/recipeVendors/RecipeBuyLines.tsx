import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
import { DETAIL_CHIP } from "@/games/wow-forever/components/food/detail/detailStyles";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import { stockLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { RECIPE_VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/recipeVendors/recipeVendorText";
import { nearestBuys } from "@mygamingassistant/api-client/wow/lib/recipeVendors/nearestBuys";
import { buyLineDetail } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import type { RecipeBuy } from "@mygamingassistant/api-client/wow/types/recipeVendors/recipeBuy";
import type { VendorPlace } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorPlace";

interface RecipeBuyLinesProps {
  buys: readonly RecipeBuy[];
  place: VendorPlace;
}

/** On a route row: "Buy Recipe: Roast Raptor from <nearest vendor>" with price, stock, distance and Directions — one line per recipe. */
export default function RecipeBuyLines({ buys, place }: RecipeBuyLinesProps) {
  const lines = nearestBuys(buys, place);
  if (lines.length === 0) return null;
  const markNearest = lines.length > 1 && place.here !== null;
  return (
    <ul className="space-y-1" aria-label={RECIPE_VENDOR_TEXT.buyRecipeLabel}>
      {lines.map((line, i) => {
        if (line.kind === "otherFaction") {
          return (
            <li key={line.buy.itemId} className="text-sm text-muted-foreground">
              {RECIPE_VENDOR_TEXT.onlyOtherSells(FACTION_NAME[line.faction])} <ItemIcon itemId={line.buy.itemId} />
              {line.buy.name}.
            </li>
          );
        }
        const { vendor, yards } = line.near;
        return (
          <li key={line.buy.itemId} className="flex flex-wrap items-center justify-between gap-x-3 text-sm" data-testid="recipe-buy-line">
            <p className="min-w-0">
              {markNearest && i === 0 ? <span className={`${DETAIL_CHIP} mr-1`}>{RECIPE_VENDOR_TEXT.nearest}</span> : null}
              {RECIPE_VENDOR_TEXT.buy} <ItemIcon itemId={line.buy.itemId} />
              <span className="font-medium">{line.buy.name}</span> {RECIPE_VENDOR_TEXT.from} <span className="font-medium">{vendor.name}</span>
              <span className="text-muted-foreground">
                {" "}
                {buyLineDetail(vendor, line.buy.sources.price, yards)}
              </span>
              {vendor.limited ? <span className={`${DETAIL_CHIP} ml-1`}>{RECIPE_VENDOR_TEXT.limited(stockLabel(vendor))}</span> : null}
            </p>
            <FoodDirectionsLink spot={vendor} name={vendor.name} />
          </li>
        );
      })}
    </ul>
  );
}
