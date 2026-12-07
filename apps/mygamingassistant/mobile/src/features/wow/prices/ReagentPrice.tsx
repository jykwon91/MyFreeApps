import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { PRICE_MESSAGES } from "../../../constants/wowPrices";
import PriceValue from "./PriceValue";

const SEPARATOR = " · ";

/** A material's auction price after its name: each, or the total for a count above 1. Nothing while prices load or if they failed: the section's status line says why. */
export default function ReagentPrice({ itemId, count }: { itemId: number; count: number }) {
  const { prices } = useAuctionPrices();
  if (!prices) return null;
  const each = auctionCopper(prices, itemId);
  if (each === undefined) {
    return (
      <>
        {SEPARATOR}
        <PriceValue copper={undefined} />
      </>
    );
  }
  return (
    <>
      {SEPARATOR}
      <PriceValue copper={each * count} suffix={count > 1 ? PRICE_MESSAGES.forCount(count) : PRICE_MESSAGES.each} />
    </>
  );
}
