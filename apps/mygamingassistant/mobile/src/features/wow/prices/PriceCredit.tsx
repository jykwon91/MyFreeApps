import { PRICES_OUT_OF_DATE_TEXT } from "@mygamingassistant/api-client/wow/data/prices/priceCopy";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { priceCreditText } from "@mygamingassistant/api-client/wow/prices/priceCreditText";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { PRICE_CREDIT_CLOCK_MS, PRICE_TEST_IDS } from "../../../constants/wowPrices";
import { useWowToneColors } from "../../../hooks/useWowToneColors";

/** "Prices from Blizzard (PvP · Alliance AH, US) · updated 3 hours ago", aged against a clock that starts when it mounts. A new snapshot remounts it (key the caller by `sourceUpdatedAt`). */
export default function PriceCredit({ prices }: { prices: AuctionPrices }) {
  const { colors, fontSize } = useTheme();
  const tones = useWowToneColors();
  const now = useNow(PRICE_CREDIT_CLOCK_MS);
  const { text, old } = priceCreditText({ server: prices.server, faction: prices.faction }, prices.sourceUpdatedAt, prices.byId.size > 0, now);
  return (
    <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={PRICE_TEST_IDS.credit}>
      {text}
      {old ? <Text style={{ color: tones.caution }}> · {PRICES_OUT_OF_DATE_TEXT}</Text> : null}
    </Text>
  );
}
