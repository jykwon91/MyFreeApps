import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import { VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { verdictText } from "@mygamingassistant/api-client/wow/lib/itemCompare/verdictText";
import type { VendorPick } from "@mygamingassistant/api-client/wow/types/vendors/vendorPick";

const LINE = "text-sm";

/** Why it's worth buying: against what you wear, else against the best item for the slot. */
export default function VendorUpgradeLine({ pick }: { pick: VendorPick }) {
  const { upgrade, pctOfBest, group } = pick;
  if (upgrade?.kind === "needs-skill") {
    return (
      <p className={LINE} data-testid="vendor-why">
        {upgrade.needs}
      </p>
    );
  }
  if (upgrade?.kind === "verdict" && upgrade.verdict) {
    return (
      <p className={LINE} data-testid="vendor-why">
        {verdictText(upgrade.verdict)} over your{" "}
        <ItemNameLink itemId={upgrade.equippedItemId} name={upgrade.equippedName} withIcon />
      </p>
    );
  }
  if (upgrade?.kind === "slot-empty") {
    return (
      <p className={LINE} data-testid="vendor-why">
        {group.label}: you have nothing there
      </p>
    );
  }
  return (
    <p className={LINE} data-testid="vendor-why">
      {pctOfBest >= 100 ? VENDOR_TEXT.bestThere : VENDOR_TEXT.pctOfBest(pctOfBest, group.label)}
    </p>
  );
}
