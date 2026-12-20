import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { useFoodPageData } from "@mygamingassistant/api-client/wow/hooks/useFoodPageData";
import { SectionError } from "@platform/mobile";
import { Stack, useLocalSearchParams } from "expo-router";
import { FOOD_DETAIL_TEST_ID, FOOD_DETAIL_TITLE, FOOD_MESSAGES } from "../../../constants/wowFood";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { usePullToRefreshPrices } from "../../../hooks/usePullToRefreshPrices";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenScroll from "../shared/WowScreenScroll";
import FoodDetailPage from "./FoodDetailPage";
import FoodDetailSkeleton from "./FoodDetailSkeleton";
import FoodNotFound from "./FoodNotFound";

/** The website's /wow-forever/food/:foodId page: one food, with how to learn, buy or cook it. Pulling down reads the prices again. */
export default function FoodDetailScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { foodId } = useLocalSearchParams<{ foodId: string }>();
  const state = useFoodPageData();
  const { server, faction } = useAuctionPrices();
  const { refreshControl } = usePullToRefreshPrices({ server, faction });
  const food = state.status === "ready" ? (state.data.foods.find((each) => String(each.id) === foodId) ?? null) : null;

  function renderBody() {
    switch (state.status) {
      case "loading":
        return <FoodDetailSkeleton />;
      case "error":
        return (
          <SectionError
            isRetrying={state.retrying}
            message={FOOD_MESSAGES.loadFoodError}
            onRetry={state.retry}
            retryLabel={FOOD_MESSAGES.retry}
            retryingLabel={FOOD_MESSAGES.retrying}
          />
        );
      case "ready":
        return food ? <FoodDetailPage data={state.data} food={food} /> : <FoodNotFound />;
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: food ? food.name : FOOD_DETAIL_TITLE }} />
      <WowScreenScroll refreshControl={refreshControl} testID={FOOD_DETAIL_TEST_ID}>
        {renderBody()}
      </WowScreenScroll>
    </>
  );
}
