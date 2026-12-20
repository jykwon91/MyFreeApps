import NoAuctionPrice from "@/games/wow-forever/components/prices/NoAuctionPrice";
import { materialsSumText, notCountedText } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedPriceText";
import type { MaterialsCost } from "@mygamingassistant/api-client/wow/types/materialsCost";

/**
 * "~1s 20c", or that nothing in it has a price. With a material unpriced the sum
 * reads "at least", and what's left out of it goes on a line of its own. Sits in a `PRICE_ROW` grid: the value takes the right
 * column, the note spans both.
 */
export default function MaterialsCostValue({ cost }: { cost: MaterialsCost }) {
  const sum = materialsSumText(cost);
  if (sum === null) return <NoAuctionPrice />;
  const note = notCountedText(cost);
  return (
    <>
      <span className="text-right font-medium tabular-nums">{sum}</span>
      {note ? <span className="col-span-2 text-xs text-muted-foreground">{note}</span> : null}
    </>
  );
}
