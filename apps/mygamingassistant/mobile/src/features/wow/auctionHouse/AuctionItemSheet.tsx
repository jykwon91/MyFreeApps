import type { AuctionPrice } from "@mygamingassistant/api-client/wow/types/auctionPrice";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import { itemLabel } from "@mygamingassistant/api-client/wow/prices/auctionFormat";
import ItemSheet from "../items/ItemSheet";
import AuctionPriceBlock from "./AuctionPriceBlock";

interface AuctionItemSheetProps {
  /** The row that was tapped. Its figures are not shown: the house's current ones for the same item are, or that it is gone. */
  item: AuctionPrice;
  prices: AuctionPrices;
  isOpen: boolean;
  onRequestClose: () => void;
}

/** The item sheet for an auction house row, with the item's prices from this house added. */
export default function AuctionItemSheet({ item, prices, isOpen, onRequestClose }: AuctionItemSheetProps) {
  return (
    <ItemSheet isOpen={isOpen} itemId={item.itemId} name={itemLabel(item.name, item.itemId)} onRequestClose={onRequestClose}>
      <AuctionPriceBlock item={prices.byId.get(item.itemId)} prices={prices} />
    </ItemSheet>
  );
}
