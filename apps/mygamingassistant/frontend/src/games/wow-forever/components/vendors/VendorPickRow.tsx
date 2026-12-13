import clsx from "clsx";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import VendorUpgradeLine from "@/games/wow-forever/components/vendors/VendorUpgradeLine";
import { DETAIL_CHIP } from "@/games/wow-forever/components/food/detail/detailStyles";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { QUALITY_TEXT_CLASSES } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { stockLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { describeClientItem } from "@mygamingassistant/api-client/wow/lib/describeClientItem";
import { priceText } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { VendorPick } from "@mygamingassistant/api-client/wow/types/vendors/vendorPick";

/** One item on a vendor's card: what it is, why it's worth it, what it costs and what you need. */
export default function VendorPickRow({ pick }: { pick: VendorPick }) {
  const { item, offer, classicAsk } = pick;
  const standing = offer.standing ?? null;
  return (
    <li className="space-y-1.5 border-t pt-3 first:border-t-0 first:pt-0" data-testid="vendor-item" data-item-id={item.id}>
      <p className={clsx("font-medium", QUALITY_TEXT_CLASSES[item.quality])}>
        <ItemNameLink itemId={item.id} name={item.name} item={item} withIcon />
      </p>
      <p className="text-xs text-muted-foreground">{describeClientItem(item)}</p>
      <VendorUpgradeLine pick={pick} />
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span data-testid="vendor-price">{pick.price > 0 ? priceText(pick.price) : "Price not in the game files"}</span>
        {standing ? (
          <span className={DETAIL_CHIP} data-testid="vendor-standing">
            {standing.standing} with {standing.faction}
          </span>
        ) : null}
        {standing ? <ProvenanceBadge provenance={offer.standingFrom === "classic" ? PROVENANCE.classic : PROVENANCE.client} /> : null}
        {offer.stock > 0 ? <span>{stockLabel(offer)}</span> : null}
      </p>
      {classicAsk && !standing ? (
        <p className="text-xs text-muted-foreground" data-testid="vendor-classic-ask">
          {VENDOR_TEXT.classicAsk(classicAsk.standing, classicAsk.faction)}
        </p>
      ) : null}
      {offer.quests.map((quest) => (
        <p key={quest} className="text-xs text-muted-foreground">
          {VENDOR_TEXT.quest(quest)}
        </p>
      ))}
    </li>
  );
}
