import { DETAIL_CHIP } from "@/games/wow-forever/components/food/detail/detailStyles";
import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import { RECIPE_VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/recipeVendors/recipeVendorText";
import { stockLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { priceText } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import type { VendorOffer } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorOffer";

interface VendorOfferRowProps {
  offer: VendorOffer;
}

/** "Recipe: Roast Raptor — learn at 175 · 50s · On your route · Limited: 1 at a time…". */
export default function VendorOfferRow({ offer }: VendorOfferRowProps) {
  const { recipe } = offer;
  const price = priceText(recipe.price);
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" data-testid="vendor-offer">
      <span className="font-medium">
        <ItemIcon itemId={recipe.itemId} />
        {recipe.name}
      </span>
      {recipe.skill !== null ? <span className="text-muted-foreground">{RECIPE_VENDOR_TEXT.learnAt(recipe.skill)}</span> : null}
      {price ? <span className="tabular-nums">{price}</span> : null}
      {recipe.onRoute ? <span className="rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">{RECIPE_VENDOR_TEXT.onRoute}</span> : null}
      {offer.limited ? <span className={DETAIL_CHIP}>{RECIPE_VENDOR_TEXT.limited(stockLabel(offer))}</span> : null}
    </li>
  );
}
