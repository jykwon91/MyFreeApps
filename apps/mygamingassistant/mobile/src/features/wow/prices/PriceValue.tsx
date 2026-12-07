import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { spokenCost } from "@mygamingassistant/api-client/wow/prices/spokenPrice";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { PRICE_MESSAGES, PRICE_TEST_IDS } from "../../../constants/wowPrices";

interface PriceValueProps {
  /** Copper per unit, or undefined for an item with no auction price (never shown as 0, which would read as free). */
  copper: number | undefined;
  /** What the price is for, shown after it and read with it: "each", "for 4". */
  suffix?: string;
}

/** An auction price as a cost ("~12s each"), or "No auction price". A screen reader hears the coins in words, not "12 s". */
export default function PriceValue({ copper, suffix }: PriceValueProps) {
  const { colors, fontSize } = useTheme();
  if (copper === undefined) {
    return (
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground, fontStyle: "italic" }} testID={PRICE_TEST_IDS.value}>
        {PRICE_MESSAGES.noPrice}
      </Text>
    );
  }
  const spoken = suffix ? `${spokenCost(copper)} ${suffix}` : spokenCost(copper);
  return (
    <Text accessibilityLabel={spoken} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={PRICE_TEST_IDS.value}>
      {suffix ? `${formatCost(copper)} ${suffix}` : formatCost(copper)}
    </Text>
  );
}
