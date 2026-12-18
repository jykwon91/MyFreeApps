import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
import GoldHerbOtherSpots from "@/games/wow-forever/components/gold/GoldHerbOtherSpots";
import NoAuctionPrice from "@/games/wow-forever/components/prices/NoAuctionPrice";
import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { levelRange } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { herbSpotLabel } from "@mygamingassistant/api-client/wow/gold/herbSpotLabel";
import { HERB_VERDICT } from "@mygamingassistant/api-client/wow/types/gold/herbVerdict";
import { HERB_CHEAP_REASON } from "@mygamingassistant/api-client/wow/data/gold/herbGoldCopy";
import type { HerbGoldRow } from "@mygamingassistant/api-client/wow/types/gold/herbGoldRow";

interface GoldHerbRowProps {
  row: HerbGoldRow;
  rank: number;
  /** False while the prices didn't load: "no auction price" would then wrongly say nobody is selling it. */
  showPrice: boolean;
}

/** One herb to pick for gold: its auction price, and the subzone with the most of it, with Directions. */
export default function GoldHerbRow({ row, rank, showPrice }: GoldHerbRowProps) {
  const cheap = row.verdict === HERB_VERDICT.cheap;
  return (
    <li
      className={`rounded-xl border bg-card p-4 space-y-2 ${cheap ? "opacity-70" : ""}`}
      data-herb={row.itemId}
      data-verdict={row.verdict ?? undefined}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <h3 className="min-w-0 font-semibold">
          <span className="text-muted-foreground">{rank}.</span> <ItemIcon itemId={row.itemId} />
          {row.name}
          {cheap && (
            <span className="ml-2 rounded-full border px-2 py-0.5 align-middle text-xs font-normal text-muted-foreground" title={HERB_CHEAP_REASON}>
              Not worth the trip
            </span>
          )}
        </h3>
        {showPrice ? (
          <div className="sm:text-right" data-testid="herb-price">
            {row.copper === undefined ? (
              <p className="text-sm">
                <NoAuctionPrice />
              </p>
            ) : (
              <>
                <p className="text-lg font-semibold tabular-nums">{formatCost(row.copper)} each</p>
                <p className="text-xs text-muted-foreground">at the auction house{row.forSale ? `, ${row.forSale} for sale` : ""}</p>
                {row.cheapest === undefined ? null : (
                  <p className="text-xs text-muted-foreground">Cheapest listing {formatCost(row.cheapest)}</p>
                )}
              </>
            )}
          </div>
        ) : null}
      </div>
      <p className="text-sm">
        Most near {herbSpotLabel(row.spot)} — {row.count} spawn points in the zone
        {row.levels ? `, zone ${levelRange(row.levels)}` : ""}.
      </p>
      <FoodDirectionsLink spot={row.spot} name={`${row.name} in ${row.spot.zoneName}`} />
      <GoldHerbOtherSpots herb={row.name} others={row.others} />
    </li>
  );
}
