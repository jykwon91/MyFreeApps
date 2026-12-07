import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
import { DETAIL_CHIP } from "@/games/wow-forever/components/food/detail/detailStyles";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { RECIPE_VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/recipeVendors/recipeVendorText";
import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { distanceText } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { VendorSpot } from "@mygamingassistant/api-client/wow/types/recipeSources";

interface VendorHeadingProps {
  vendor: VendorSpot;
  yards: number | null;
}

/** Who and where: name · title, place · coords, faction and distance — and Directions on the World Map. */
export default function VendorHeading({ vendor, yards }: VendorHeadingProps) {
  const distance = distanceText(yards);
  const faction = vendor.faction === FACTION.neutral ? RECIPE_VENDOR_TEXT.neutral : FACTION_NAME[vendor.faction];
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-3">
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm">
          <span className="font-semibold">{vendor.name}</span>
          {vendor.title ? <span className="text-muted-foreground"> · {vendor.title}</span> : null}
        </p>
        <p className="text-xs text-muted-foreground">
          {placeLabel(vendor)} · {vendor.x.toFixed(1)}, {vendor.y.toFixed(1)}
        </p>
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className={DETAIL_CHIP}>{faction}</span>
          {distance ? <span>{distance}</span> : null}
        </p>
      </div>
      <FoodDirectionsLink spot={vendor} name={vendor.name} />
    </div>
  );
}
