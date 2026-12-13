import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
import { DETAIL_CHIP } from "@/games/wow-forever/components/food/detail/detailStyles";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { GearVendor } from "@mygamingassistant/api-client/wow/types/vendors/gearVendor";

/** A vendor: name, title and side, then each place they stand with directions. */
export default function VendorPlaceLine({ vendor }: { vendor: GearVendor }) {
  return (
    <li className="space-y-0.5" data-testid="vendor-line">
      <p className="flex flex-wrap items-center gap-x-2 text-sm">
        <span className="font-semibold">{vendor.name}</span>
        {vendor.title ? <span className="text-muted-foreground">{vendor.title}</span> : null}
        <span className={DETAIL_CHIP}>{FACTION_NAME[vendor.faction]}</span>
      </p>
      {vendor.places.map((place) =>
        place.kind === "instance" ? (
          <p key={place.name} className="text-xs text-muted-foreground">
            {VENDOR_TEXT.instance(place.name)}
          </p>
        ) : (
          <div key={`${place.zoneId}-${place.x}-${place.y}`} className="flex flex-wrap items-center justify-between gap-x-3">
            <p className="text-xs text-muted-foreground">
              {placeLabel(place)} · {place.x.toFixed(1)}, {place.y.toFixed(1)}
            </p>
            <FoodDirectionsLink spot={place} name={vendor.name} />
          </div>
        ),
      )}
    </li>
  );
}
