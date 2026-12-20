import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import type { FoodRecord } from "@mygamingassistant/api-client/wow/types/food";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { FOOD_TEST_IDS } from "../../../constants/wowFood";
import { foodPriceLine } from "../../../utils/foodPriceText";
import PriceSlot from "../professionTiers/PriceSlot";

/** "Cook ~24c · Buy ~1s 10c" under a pick; a loading bar while the prices come, nothing if they never do (the screen's price line says so). */
export default function FoodPriceLine({ food }: { food: FoodRecord }) {
  const { colors, fontSize } = useTheme();
  const { status, prices } = useAuctionPrices();
  if (!prices && status !== LOAD_STATUS.loading) return null;
  const line = prices ? foodPriceLine(food, prices) : null;
  return (
    <PriceSlot fontSize={fontSize.sm} isLoading={prices === null} width="70%">
      {line ? (
        <Text accessibilityLabel={line.spoken} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={FOOD_TEST_IDS.priceLine}>
          {line.text}
        </Text>
      ) : null}
    </PriceSlot>
  );
}
