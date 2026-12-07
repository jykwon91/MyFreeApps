import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
import { DETAIL_CHIP } from "@/games/wow-forever/components/food/detail/detailStyles";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { REPUTATION_TEXT } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { placeLabel, stockLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { ReputationVendor } from "@mygamingassistant/api-client/wow/types/reputation/reputationVendor";

/** Who sells it and where: name · title, place · coords and Directions — or the instance they stand in. */
export default function RewardVendorLine({ vendor }: { vendor: ReputationVendor }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1" data-testid="reward-vendor">
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm">
          <span className="font-semibold">{vendor.name}</span>
          {vendor.title ? <span className="text-muted-foreground"> · {vendor.title}</span> : null}
        </p>
        <p className="text-xs text-muted-foreground">
          {vendor.spot
            ? `${placeLabel(vendor.spot)} · ${vendor.spot.x.toFixed(1)}, ${vendor.spot.y.toFixed(1)}`
            : `${vendor.instance} · ${REPUTATION_TEXT.instanceVendor}`}
        </p>
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className={DETAIL_CHIP}>{FACTION_NAME[vendor.faction]}</span>
          {vendor.stock > 0 ? <span>{stockLabel({ stock: vendor.stock, restockMinutes: vendor.restockMinutes })}</span> : null}
        </p>
      </div>
      {vendor.spot ? <FoodDirectionsLink spot={vendor.spot} name={vendor.name} /> : null}
    </li>
  );
}
