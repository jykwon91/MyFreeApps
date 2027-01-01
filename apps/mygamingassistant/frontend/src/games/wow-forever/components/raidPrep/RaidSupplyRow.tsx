import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import AuctionPriceValue from "@/games/wow-forever/components/prices/AuctionPriceValue";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import RaidSupplyHowTo, { type RaidSupplyContext } from "@/games/wow-forever/components/raidPrep/RaidSupplyHowTo";
import { CONJURED_ITEMS } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { isRaidItemChecked } from "@mygamingassistant/api-client/wow/lib/raidPrep/isRaidItemChecked";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { OWNED_COPY } from "@mygamingassistant/api-client/wow/data/owned/ownedCopy";
import type { SupplyTickState } from "@mygamingassistant/api-client/wow/types/raidPrep/supplyTickState";
import type { ConsumableRow } from "@mygamingassistant/api-client/wow/types/raidPrep/consumableRow";
import type { RaidPrepItem } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepItem";

interface RaidSupplyRowProps {
  row: ConsumableRow;
  item: RaidPrepItem;
  state: SupplyTickState;
  /** How many the character has and where; null when the bags aren't known. */
  heldText: string | null;
  onToggle: () => void;
  context: RaidSupplyContext;
}

/** One consumable: a tick for what you have, what it's for, its price and how to get it. */
export default function RaidSupplyRow({ row, item, state, heldText, onToggle, context }: RaidSupplyRowProps) {
  const [itemId, tier, why] = row;
  const { prices } = context;
  return (
    <li data-testid="raid-prep-supply" data-tier={tier} className="space-y-1 rounded-xl border bg-card p-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-1">
        <label className="flex min-h-11 min-w-11 items-center">
          <input type="checkbox" className="h-5 w-5" aria-label={OWNED_COPY.haveLabel(item.name)} checked={state.checked} onChange={onToggle} />
        </label>
        <ItemNameLink itemId={itemId} name={item.name} className="font-medium" withIcon />
        {isRaidItemChecked(itemId) ? <ProvenanceBadge {...RAID_PREP_PROOF.itemChecked} /> : null}
      </div>
      {heldText ? (
        <p data-testid="raid-prep-supply-held" data-source={state.auto ? "auto" : "none"} className={state.auto ? "font-medium" : "text-muted-foreground"}>
          {heldText}
        </p>
      ) : null}
      {state.manual ? <p className="text-xs text-muted-foreground">{OWNED_COPY.supplyTickedByYou}</p> : null}
      <p className="text-muted-foreground">
        {tier} · {why} <ProvenanceBadge {...RAID_PREP_PROOF.consumable} />
      </p>
      {CONJURED_ITEMS.has(itemId) ? (
        <p className="text-muted-foreground">{RAID_PREP_COPY.noAuction}</p>
      ) : (
        <p>
          {RAID_PREP_COPY.auctionHouse} <AuctionPriceValue copper={prices ? auctionCopper(prices, itemId) : undefined} />
        </p>
      )}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-2">{RAID_PREP_COPY.howToGet}</summary>
        <div className="text-muted-foreground">
          <RaidSupplyHowTo itemId={itemId} item={item} context={context} />
        </div>
      </details>
    </li>
  );
}
