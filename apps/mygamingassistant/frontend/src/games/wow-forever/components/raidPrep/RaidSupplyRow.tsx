import AuctionPriceValue from "@/games/wow-forever/components/prices/AuctionPriceValue";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import RaidSupplyHowTo, { type RaidSupplyContext } from "@/games/wow-forever/components/raidPrep/RaidSupplyHowTo";
import { CONJURED_ITEMS } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { supplyHeldText } from "@mygamingassistant/api-client/wow/lib/owned/supplyHeldText";
import type { ItemOwnership } from "@mygamingassistant/api-client/wow/types/owned/itemOwnership";
import type { ConsumableRow } from "@mygamingassistant/api-client/wow/types/raidPrep/consumableRow";
import type { RaidPrepItem } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepItem";

interface RaidSupplyRowProps {
  row: ConsumableRow;
  item: RaidPrepItem;
  checked: boolean;
  onToggle: () => void;
  /** What the character has of it, from the saved bags. */
  have: ItemOwnership;
  /** False when no bags were added: nothing can be said about what's carried. */
  known: boolean;
  context: RaidSupplyContext;
}

/** One consumable: tick when it's in your bags, what it's for, its price and how to get it. */
export default function RaidSupplyRow({ row, item, checked, onToggle, have, known, context }: RaidSupplyRowProps) {
  const [itemId, tier, why] = row;
  const { prices } = context;
  const carried = have.bags + have.bank;
  const auto = carried > 0;
  const heldText = supplyHeldText(have, known);
  return (
    <li data-testid="raid-prep-supply" data-tier={tier} className="space-y-1 rounded-xl border bg-card p-3 text-sm">
      <div className="flex items-center gap-1">
        <label className="flex min-h-11 min-w-11 items-center">
          <input type="checkbox" className="h-5 w-5" aria-label={`Packed ${item.name}`} checked={checked || auto} disabled={auto} onChange={onToggle} />
        </label>
        <ItemNameLink itemId={itemId} name={item.name} className="font-medium" withIcon />
      </div>
      {heldText ? (
        <p data-testid="raid-prep-supply-held" data-source={auto ? "auto" : "none"} className={auto ? "font-medium" : "text-muted-foreground"}>
          {heldText}
        </p>
      ) : null}
      {checked && !auto ? <p className="text-xs text-muted-foreground">Ticked by you.</p> : null}
      <p className="text-muted-foreground">
        {tier} · {why} <ProvenanceBadge {...RAID_PREP_PROOF.consumable} />
      </p>
      {CONJURED_ITEMS.has(itemId) ? (
        <p className="text-muted-foreground">Can&apos;t be bought at the auction house.</p>
      ) : (
        <p>
          Auction house: <AuctionPriceValue copper={prices ? auctionCopper(prices, itemId) : undefined} />
        </p>
      )}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-2">How to get it</summary>
        <div className="text-muted-foreground">
          <RaidSupplyHowTo itemId={itemId} item={item} context={context} />
        </div>
      </details>
    </li>
  );
}
