import { cookOrBuyVerdict } from "@mygamingassistant/api-client/wow/food/foodPriceText";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { materialsCost } from "@mygamingassistant/api-client/wow/prices/materialsCost";
import type { FoodRecord } from "@mygamingassistant/api-client/wow/types/food";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import { auctionPriceText, ingredientsText } from "../../../utils/foodPriceText";
import PriceStatusLine from "../prices/PriceStatusLine";
import SectionCard from "../shared/SectionCard";
import FoodPriceRow from "./FoodPriceRow";

/**
 * Buy or cook: the food's own auction price beside its ingredients', and the recipe's when a recipe item teaches it. Nothing to type,
 * because the prices come from the US auction house.
 */
export default function FoodPriceCard({ food }: { food: FoodRecord }) {
  const { colors, spacing, fontSize } = useTheme();
  const { status, prices } = useAuctionPrices();
  const isLoading = status === LOAD_STATUS.loading;
  const ingredients = prices ? materialsCost(food.reagents, prices) : null;
  const buy = prices ? auctionCopper(prices, food.id) : undefined;
  const { recipeItem, recipe } = food.learn;
  const verdict = ingredients ? cookOrBuyVerdict(ingredients, buy) : null;
  const hasRows = prices !== null || isLoading;
  return (
    <View testID={FOOD_TEST_IDS.prices}>
      <SectionCard title={FOOD_MESSAGES.buyOrCook}>
        <PriceStatusLine withoutPrices={FOOD_MESSAGES.withoutPrices} />
        {hasRows ? (
          <View style={{ gap: spacing.sm }}>
            {food.reagents.length > 0 ? <FoodPriceRow isLoading={isLoading} label={FOOD_MESSAGES.ingredientsCost} price={ingredients ? ingredientsText(ingredients) : auctionPriceText(undefined)} /> : null}
            <FoodPriceRow isLoading={isLoading} label={FOOD_MESSAGES.buyAtAuction(food.name)} price={auctionPriceText(buy)} />
            {ingredients && ingredients.missing.length > 0 && ingredients.missing.length < ingredients.materials ? (
              <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{FOOD_MESSAGES.notTheFullCost(ingredients.missing)}</Text>
            ) : null}
            {verdict ? <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{verdict}</Text> : null}
            {recipeItem !== null && recipe && prices ? <FoodPriceRow isLoading={false} label={FOOD_MESSAGES.recipeCost(recipe)} price={auctionPriceText(auctionCopper(prices, recipeItem))} /> : null}
          </View>
        ) : null}
      </SectionCard>
    </View>
  );
}
