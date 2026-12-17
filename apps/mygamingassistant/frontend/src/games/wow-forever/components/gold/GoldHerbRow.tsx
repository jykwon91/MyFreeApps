import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
import NoAuctionPrice from "@/games/wow-forever/components/prices/NoAuctionPrice";
import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { levelRange, placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { HerbGoldRow } from "@mygamingassistant/api-client/wow/types/gold/herbGoldRow";

interface GoldHerbRowProps {
  row: HerbGoldRow;
  rank: number;
}

/** One herb to pick for gold: its auction price, and the subzone with the most of it, with Directions. */
export default function GoldHerbRow({ row, rank }: GoldHerbRowProps) {
  const others = row.others.map((o) => `${o.zoneName} (${o.count})`).join(", ");
  return (
    <li className="rounded-xl border bg-card p-4 space-y-2" data-herb={row.itemId}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0 space-y-0.5">
          <h3 className="font-semibold">
            <span className="text-muted-foreground">{rank}.</span> <ItemIcon itemId={row.itemId} />
            {row.name}
          </h3>
          <p className="text-xs text-muted-foreground">Needs Herbalism {row.requires}</p>
        </div>
        <div className="sm:text-right" data-testid="herb-price">
          {row.copper === undefined ? (
            <p className="text-sm">
              <NoAuctionPrice />
            </p>
          ) : (
            <>
              <p className="text-lg font-semibold tabular-nums">{formatCost(row.copper)} each</p>
              <p className="text-xs text-muted-foreground">at the auction house{row.forSale ? `, ${row.forSale} for sale` : ""}</p>
            </>
          )}
        </div>
      </div>
      <p className="text-sm">
        Most near {placeLabel(row.spot)} ({Math.round(row.spot.x)}, {Math.round(row.spot.y)}) — {row.count} spawn points in the zone
        {row.levels ? `, zone ${levelRange(row.levels)}` : ""}.
      </p>
      {others ? <p className="text-xs text-muted-foreground">Also in {others}.</p> : null}
      <FoodDirectionsLink spot={row.spot} name={`${row.name} in ${row.spot.zoneName}`} />
    </li>
  );
}
