import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import { vendorWhy } from "@mygamingassistant/api-client/wow/lib/vendors/vendorPickText";
import type { VendorPick } from "@mygamingassistant/api-client/wow/types/vendors/vendorPick";

/** Why it's worth buying: against what you wear, else against the best item for the slot. */
export default function VendorUpgradeLine({ pick }: { pick: VendorPick }) {
  const { text, over } = vendorWhy(pick);
  return (
    <p className="text-sm" data-testid="vendor-why">
      {text}
      {over ? (
        <>
          {" "}
          <ItemNameLink itemId={over.itemId} name={over.name} withIcon />
        </>
      ) : null}
    </p>
  );
}
