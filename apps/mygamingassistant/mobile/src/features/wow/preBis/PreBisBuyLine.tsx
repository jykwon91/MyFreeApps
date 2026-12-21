import { PRE_BIS_PRICEY_COPPER } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { isAuctionable } from "@mygamingassistant/api-client/wow/lib/itemPages/auctionable";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import type { ItemBind } from "@mygamingassistant/api-client/wow/types/itemPages/itemBind";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { PRICE_MESSAGES } from "../../../constants/wowPrices";
import { PRE_BIS_MESSAGES } from "../../../constants/wowPreBis";
import { auctionPriceText } from "../../../utils/preBisPrices";
import PreBisPriceRow from "./PreBisPriceRow";

/** The auction house line: the live price, or why it can't be bought. Nothing while the prices load (the section's status line says so). */
export default function PreBisBuyLine({ itemId, bind }: { itemId: number; bind: ItemBind | null }) {
  const { colors, fontSize } = useTheme();
  const { prices } = useAuctionPrices();
  if (!isAuctionable(bind)) return <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{PRE_BIS_COPY.auctionBound}</Text>;
  if (!prices) return null;
  const copper = auctionCopper(prices, itemId);
  const isPricey = copper !== undefined && copper >= PRE_BIS_PRICEY_COPPER;
  return <PreBisPriceRow label={PRE_BIS_MESSAGES.auctionRow} noPrice={PRICE_MESSAGES.noPrice} note={isPricey ? PRE_BIS_COPY.veryExpensive.trim() : null} price={auctionPriceText(copper)} />;
}
