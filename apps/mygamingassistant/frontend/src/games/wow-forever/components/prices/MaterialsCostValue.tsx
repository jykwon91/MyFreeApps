import NoAuctionPrice from "@/games/wow-forever/components/prices/NoAuctionPrice";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import type { MaterialsCost } from "@mygamingassistant/api-client/wow/types/materialsCost";

/**
 * "~1s 20c", or that nothing in it has a price. With a material unpriced the sum
 * reads "at least", and what's left out of it goes on a line of its own. Sits in a `PRICE_ROW` grid: the value takes the right
 * column, the note spans both.
 */
export default function MaterialsCostValue({ cost }: { cost: MaterialsCost }) {
  if (cost.missing.length === cost.materials) return <NoAuctionPrice />;
  return (
    <>
      <span className="text-right font-medium tabular-nums">
        {cost.missing.length ? "at least " : null}
        {formatCost(cost.total)}
      </span>
      {cost.missing.length ? (
        <span className="col-span-2 text-xs text-muted-foreground">Not the full cost. Not counted, no auction price: {cost.missing.join(", ")}</span>
      ) : null}
    </>
  );
}
