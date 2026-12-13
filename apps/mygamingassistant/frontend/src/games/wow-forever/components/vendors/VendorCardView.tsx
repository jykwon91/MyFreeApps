import { useId, useState } from "react";
import ExpandToggle from "@/games/wow-forever/components/shared/ExpandToggle";
import VendorPickRow from "@/games/wow-forever/components/vendors/VendorPickRow";
import VendorPlaceLine from "@/games/wow-forever/components/vendors/VendorPlaceLine";
import { VENDOR_NAMES_SHOWN } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import type { VendorCard } from "@mygamingassistant/api-client/wow/types/vendors/vendorCard";

/** The vendors that sell the same things, then those things. */
export default function VendorCardView({ card }: { card: VendorCard }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const vendors = open ? card.vendors : card.vendors.slice(0, VENDOR_NAMES_SHOWN);
  const more = card.vendors.length - VENDOR_NAMES_SHOWN;
  return (
    <li className="space-y-3 rounded-xl border bg-card p-3 sm:p-4" data-testid="vendor-card">
      <ul id={listId} className="space-y-2">
        {vendors.map((vendor) => (
          <VendorPlaceLine key={vendor.npcId} vendor={vendor} />
        ))}
      </ul>
      {more > 0 ? <ExpandToggle
          expanded={open}
          controlsId={listId}
          collapsedLabel={`Show ${more} more vendors`}
          expandedLabel="Show fewer vendors"
          onToggle={() => setOpen((v) => !v)}
        /> : null}
      <ul className="space-y-3 border-t pt-3">
        {card.picks.map((pick) => (
          <VendorPickRow key={`${pick.item.id}-${pick.offer.npcId}`} pick={pick} />
        ))}
      </ul>
    </li>
  );
}
