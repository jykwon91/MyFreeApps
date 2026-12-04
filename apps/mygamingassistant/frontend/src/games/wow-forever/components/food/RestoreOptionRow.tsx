import NoAuctionPrice from "@/games/wow-forever/components/prices/NoAuctionPrice";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { describeAmount, describeWay } from "@mygamingassistant/api-client/wow/food/restoreText";
import type { ItemSources } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { RestoreOption } from "@mygamingassistant/api-client/wow/types/restoreOption";
import type { RestoreTrack } from "@mygamingassistant/api-client/wow/types/restoreTrack";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface RestoreOptionRowProps {
  option: RestoreOption;
  track: RestoreTrack;
  faction: PlayerFaction;
  sources: ItemSources;
  /** Auction house price in copper; undefined = not listed, null = prices not loaded. */
  auctionCopper: number | undefined | null;
}

/** One option: the item, what it restores, how to get it, and its auction price when we have one. */
export default function RestoreOptionRow({ option, track, faction, sources, auctionCopper }: RestoreOptionRowProps) {
  return (
    <li className="rounded-lg border bg-card p-3 space-y-1" data-testid="restore-option">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-medium">
          <ItemNameLink itemId={option.id} name={option.name} withIcon />
        </span>
        <span className="text-sm text-muted-foreground">{describeAmount(option, track)}</span>
      </p>
      <p className="text-xs text-muted-foreground">
        Level {option.level} · {describeWay(option, sources, faction)}
      </p>
      {auctionCopper === null || option.way === "mage" ? null : (
        <p className="text-xs text-muted-foreground tabular-nums">
          Auction house {auctionCopper === undefined ? <NoAuctionPrice /> : formatCost(auctionCopper)}
        </p>
      )}
    </li>
  );
}
