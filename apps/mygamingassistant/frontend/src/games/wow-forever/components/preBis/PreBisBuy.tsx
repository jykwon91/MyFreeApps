import AuctionPriceValue from "@/games/wow-forever/components/prices/AuctionPriceValue";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { PRE_BIS_PRICEY_COPPER } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { isAuctionable } from "@mygamingassistant/api-client/wow/lib/itemPages/auctionable";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import type { ItemBind } from "@mygamingassistant/api-client/wow/types/itemPages/itemBind";

/** The auction house line: the live price, or why it can't be bought. */
export default function PreBisBuy({ itemId, bind }: { itemId: number; bind: ItemBind | null }) {
  const { prices } = useAuctionPrices();
  if (!isAuctionable(bind)) return <p>{PRE_BIS_COPY.auctionBound}</p>;
  const copper = prices ? auctionCopper(prices, itemId) : undefined;
  return (
    <p>
      {PRE_BIS_COPY.auctionLabel} {prices ? <AuctionPriceValue copper={copper} /> : PRE_BIS_COPY.priceNotLoaded}
      {copper !== undefined && copper >= PRE_BIS_PRICEY_COPPER ? PRE_BIS_COPY.veryExpensive : ""}
    </p>
  );
}
