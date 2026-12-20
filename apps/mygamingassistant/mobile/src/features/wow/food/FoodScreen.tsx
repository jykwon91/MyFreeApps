import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { useFoodPageData } from "@mygamingassistant/api-client/wow/hooks/useFoodPageData";
import { SectionError } from "@platform/mobile";
import { FOOD_MESSAGES, FOOD_TEST_ID } from "../../../constants/wowFood";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { usePullToRefreshPrices } from "../../../hooks/usePullToRefreshPrices";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowFormScroll from "../shared/WowFormScroll";
import FoodPicker from "./FoodPicker";
import FoodSkeleton from "./FoodSkeleton";

/**
 * The website's /wow-forever/food page: what to eat and drink at a level, and the best food to cook for a class and activity.
 * The question lives in the route (so a link shares it) and is remembered for next time. Pulling down reads the prices again.
 */
export default function FoodScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const state = useFoodPageData();
  const { server, faction } = useAuctionPrices();
  const { refreshControl } = usePullToRefreshPrices({ server, faction });
  return (
    <WowFormScroll refreshControl={refreshControl} testID={FOOD_TEST_ID}>
      {state.status === "loading" ? <FoodSkeleton /> : null}
      {state.status === "error" ? (
        <SectionError
          isRetrying={state.retrying}
          message={FOOD_MESSAGES.loadError}
          onRetry={state.retry}
          retryLabel={FOOD_MESSAGES.retry}
          retryingLabel={FOOD_MESSAGES.retrying}
        />
      ) : null}
      {state.status === "ready" ? <FoodPicker data={state.data} /> : null}
    </WowFormScroll>
  );
}
