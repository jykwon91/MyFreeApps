import { ITEM_BROWSER_TEXT, ITEM_INDEX_STATUS } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserConfig";
import { useItemIndex } from "@mygamingassistant/api-client/wow/hooks/useItemIndex";
import { SectionError } from "@platform/mobile";
import { ITEM_MESSAGES, ITEMS_TEST_ID } from "../../../constants/wowItems";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenScroll from "../shared/WowScreenScroll";
import ItemsSkeleton from "./ItemsSkeleton";
import ItemsView from "./ItemsView";

/** The website's /wow-forever/items page: every item the Forever game files have shown, searched, filtered and sorted. */
export default function ItemsScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const state = useItemIndex();
  if (state.status === ITEM_INDEX_STATUS.ready) return <ItemsView index={state.data} />;
  return (
    <WowScreenScroll testID={`${ITEMS_TEST_ID}-pending`}>
      {state.status === ITEM_INDEX_STATUS.loading ? (
        <ItemsSkeleton />
      ) : (
        <SectionError
          isRetrying={state.retrying}
          message={ITEM_BROWSER_TEXT.loadError}
          onRetry={state.retry}
          retryLabel={ITEM_MESSAGES.retry}
          retryingLabel={ITEM_MESSAGES.retrying}
        />
      )}
    </WowScreenScroll>
  );
}
