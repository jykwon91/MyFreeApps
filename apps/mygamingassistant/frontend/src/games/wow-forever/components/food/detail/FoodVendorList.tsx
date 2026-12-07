import { useState } from "react";
import { Button } from "@platform/ui";
import FoodVendorRow from "@/games/wow-forever/components/food/detail/FoodVendorRow";
import { SHARED_STOCK_NOTE } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { vendorKey } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorKey";
import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { VENDORS_MAX } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageConfig";
import { vendorListParts } from "@mygamingassistant/api-client/wow/lib/itemPages/vendorListParts";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { VendorSpot } from "@mygamingassistant/api-client/wow/types/recipeSources";

interface FoodVendorListProps {
  vendors: readonly VendorSpot[];
  faction: PlayerFaction;
  zoneId: number | null;
}

/** Vendors you can buy from (your zone first), the other faction's behind a toggle. */
export default function FoodVendorList({ vendors, faction, zoneId }: FoodVendorListProps) {
  const [expanded, setExpanded] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const { shown, showMore, notListed, hasLimited, other, otherName, otherNoun } = vendorListParts(vendors, faction, zoneId, expanded);
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{ITEM_SOURCES_COPY.soldBy}</p>
      {shown.length ? (
        <ul className="space-y-2">
          {shown.map((v) => (
            <FoodVendorRow key={vendorKey(v)} vendor={v} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{ITEM_SOURCES_COPY.onlyOtherVendors(otherName)}</p>
      )}
      {hasLimited ? <p className="text-xs text-muted-foreground">{SHARED_STOCK_NOTE}</p> : null}
      {notListed > 0 ? <p className="text-xs text-muted-foreground">{ITEM_SOURCES_COPY.moreAcrossWorld(notListed)}</p> : null}
      <div className="flex flex-wrap gap-2">
        {showMore > 0 ? (
          <Button variant="secondary" onClick={() => setExpanded(true)}>
            {ITEM_SOURCES_COPY.showMoreVendors(showMore)}
          </Button>
        ) : null}
        {other.length > 0 && !showOther ? (
          <Button variant="ghost" onClick={() => setShowOther(true)}>
            {ITEM_SOURCES_COPY.showOtherVendors(other.length, otherName, otherNoun)}
          </Button>
        ) : null}
      </div>
      {showOther ? (
        <div className="space-y-2 rounded-lg border border-dashed p-3">
          <p className="text-sm font-medium">
            {ITEM_SOURCES_COPY.otherVendorsHeading(otherName, otherNoun)}{" "}
            <span className="font-normal text-muted-foreground">{ITEM_SOURCES_COPY.otherVendorsNote}</span>
          </p>
          <ul className="space-y-2" aria-label={ITEM_SOURCES_COPY.otherVendorsHeading(otherName, otherNoun)}>
            {other.slice(0, VENDORS_MAX).map((v) => (
              <FoodVendorRow key={vendorKey(v)} vendor={v} />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
