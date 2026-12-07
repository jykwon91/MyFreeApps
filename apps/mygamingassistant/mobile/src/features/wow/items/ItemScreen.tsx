import { ITEM_PAGE_COPY, itemPageNoteParagraphs } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { useItemPage } from "@mygamingassistant/api-client/wow/hooks/useItemPage";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { itemHeaderLine } from "@mygamingassistant/api-client/wow/lib/itemPages/itemHeaderLine";
import { parseItemId } from "@mygamingassistant/api-client/wow/lib/itemPages/itemPageHref";
import { ITEM_PAGE_RESULT } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageResultKind";
import { SectionError } from "@platform/mobile";
import { Stack, useLocalSearchParams } from "expo-router";
import { ITEM_MESSAGES, ITEM_TEST_ID } from "../../../constants/wowItems";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import { itemScreenTitle } from "../../../utils/itemScreenTitle";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenScroll from "../shared/WowScreenScroll";
import ItemHeader from "./ItemHeader";
import ItemHowToGet from "./ItemHowToGet";
import ItemNotFound from "./ItemNotFound";
import ItemPageSkeleton from "./ItemPageSkeleton";
import ItemTooltipBlock from "./ItemTooltipBlock";
import OtherItemView from "./OtherItemView";

/** The website's /wow-forever/items/:id page: what an item is and how to get it. */
export default function ItemScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [{ faction, zoneId, level }] = usePlayerSettings();
  const state = useItemPage(parseItemId(id));
  const result = state.status === "ready" ? state.result : null;
  const title = itemScreenTitle(result);

  function renderBody() {
    if (state.status === "loading") return <ItemPageSkeleton />;
    if (state.status === "error") {
      return (
        <SectionError
          isRetrying={state.retrying}
          message={ITEM_PAGE_COPY.loadError}
          onRetry={state.retry}
          retryLabel={ITEM_MESSAGES.retry}
          retryingLabel={ITEM_MESSAGES.retrying}
        />
      );
    }
    switch (state.result.kind) {
      case ITEM_PAGE_RESULT.found: {
        const { page } = state.result;
        return (
          <>
            <ItemHeader itemId={page.item.id} line={itemHeaderLine(page.item)} name={page.item.name} quality={page.item.quality} />
            <ItemTooltipBlock facts={page.facts} item={page.item} />
            <ItemHowToGet faction={faction} level={level} page={page} zoneId={zoneId} />
            <AboutPageRow paragraphs={itemPageNoteParagraphs(page.clientBuild)} title={ITEM_PAGE_COPY.aboutTitle} />
          </>
        );
      }
      case ITEM_PAGE_RESULT.other:
        return <OtherItemView clientBuild={state.result.clientBuild} item={state.result.item} itemId={parseItemId(id) ?? 0} />;
      case ITEM_PAGE_RESULT.unseen:
        return <ItemNotFound name={state.result.name} />;
      case ITEM_PAGE_RESULT.unknown:
        return <ItemNotFound name={null} />;
    }
  }

  return (
    <>
      <Stack.Screen options={{ title }} />
      <WowScreenScroll testID={ITEM_TEST_ID}>{renderBody()}</WowScreenScroll>
    </>
  );
}
