import type { AuctionPrice } from "@mygamingassistant/api-client/wow/types/auctionPrice";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { AUCTION_MESSAGES, AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";
import { auctionFigures } from "../../../utils/auctionFigures";
import PriceCredit from "../prices/PriceCredit";

interface AuctionPriceBlockProps {
  /** The item in the house's current prices; undefined when the house no longer lists it. */
  item: AuctionPrice | undefined;
  /** The house the item is priced on, for its credit line and snapshot age. */
  prices: AuctionPrices;
}

/** What the item sheet adds for an item from the auction house: market value, the cheapest listing, how many are on sale, and whose house and when. */
export default function AuctionPriceBlock({ item, prices }: AuctionPriceBlockProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (item === undefined) {
    return (
      <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
        {AUCTION_MESSAGES.noLongerOnSale}
      </Text>
    );
  }
  const { marketValue, cheapest, onSale } = auctionFigures(item);
  const lines = [
    { label: AUCTION_MESSAGES.marketValue, figure: marketValue },
    { label: AUCTION_MESSAGES.cheapest, figure: cheapest },
    { label: AUCTION_MESSAGES.onSale, figure: onSale },
  ];
  return (
    <View style={{ gap: spacing.xs }} testID={AUCTION_TEST_IDS.priceBlock}>
      {lines.map(({ label, figure }) => (
        <Text accessibilityLabel={`${label}: ${figure.spoken}`} key={label} style={{ fontSize: fontSize.md, color: colors.foreground }}>
          <Text style={{ color: colors.mutedForeground }}>{label}: </Text>
          <Text style={{ fontWeight: "700" }}>{figure.text}</Text>
        </Text>
      ))}
      <PriceCredit hasPrices={prices.byId.size > 0} house={prices} key={prices.sourceUpdatedAt ?? "none"} sourceUpdatedAt={prices.sourceUpdatedAt} />
    </View>
  );
}
