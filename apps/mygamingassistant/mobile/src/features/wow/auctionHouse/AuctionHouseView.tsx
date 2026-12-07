import { auctionEmptyMessage } from "@mygamingassistant/api-client/wow/lib/auctionHouse/auctionEmptyMessage";
import { lookupAuctionItems } from "@mygamingassistant/api-client/wow/lib/auctionHouse/auctionLookup";
import { auctionResultsCountText } from "@mygamingassistant/api-client/wow/lib/auctionHouse/auctionResultsCountText";
import { AUCTION_LIST_COPY, noPricesText } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterLabels";
import { PRICE_FACTION_LABEL } from "@mygamingassistant/api-client/wow/data/priceFactions";
import { useLoadFreshWowPricesMutation } from "@mygamingassistant/api-client/wow/api/wowPricesApi";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { itemQuality } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { itemLabel } from "@mygamingassistant/api-client/wow/prices/auctionFormat";
import { priceHouseLabel } from "@mygamingassistant/api-client/wow/prices/priceHouseLabel";
import type { AuctionFilters } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilters";
import type { AuctionPrice } from "@mygamingassistant/api-client/wow/types/auctionPrice";
import type { PriceFaction } from "@mygamingassistant/api-client/wow/types/priceFaction";
import { SearchField, useAnnouncement, useRefresh, useTheme, useToast } from "@platform/mobile";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { FlatList, Keyboard, View } from "react-native";
import { ITEM_COUNT_ANNOUNCE_DELAY_MS } from "../../../constants/wowItems";
import { AUCTION_LIST_WINDOW, AUCTION_MESSAGES, AUCTION_NOTE, AUCTION_TEST_ID, AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";
import { auctionListStatus } from "../../../utils/auctionListStatus";
import { clearSearchLabel } from "../../../utils/clearSearchLabel";
import { auctionFilterChips, phoneAuctionContext, phoneAuctionFilters } from "../../../utils/phoneAuctionFilters";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenFooter from "../shared/WowScreenFooter";
import ItemSheet from "../items/ItemSheet";
import PriceRefreshButton from "../prices/PriceRefreshButton";
import PriceStatusLine from "../prices/PriceStatusLine";
import AuctionCount from "./AuctionCount";
import AuctionFilterBar from "./AuctionFilterBar";
import AuctionFiltersSheet from "./AuctionFiltersSheet";
import AuctionListEmpty from "./AuctionListEmpty";
import AuctionPriceBlock from "./AuctionPriceBlock";
import AuctionRow from "./AuctionRow";
import AuctionSortSheet from "./AuctionSortSheet";
import HouseSwitch from "./HouseSwitch";

interface AuctionHouseViewProps {
  house: PriceFaction;
  onHouseChange: (house: PriceFaction) => void;
  /** What the route holds: the filters (a link's `?q=` and the params this screen doesn't have are in it, and never read). */
  filters: AuctionFilters;
  onFilters: (patch: Partial<AuctionFilters>) => void;
  /** Takes off every filter in the route (not the search or the order). */
  onClearFilters: () => void;
  /** The search words on the screen: a link's search only starts them off, and what is typed is never written back. */
  text: string;
  onTextChange: (text: string) => void;
}

const NO_ITEMS: readonly AuctionPrice[] = [];
const NO_QUALITY = () => null;

/**
 * The house switch, its credit line and Refresh now, the search, filters and sort, then every item that matches in one list.
 * The controls are always in view: only the rows below them wait for the prices, and for the icon map when the quality filter
 * or sort is on.
 */
export default function AuctionHouseView({ house, onHouseChange, filters, onFilters, onClearFilters, text, onTextChange }: AuctionHouseViewProps) {
  const { colors, spacing } = useTheme();
  const { showToast } = useToast();
  const priceState = useAuctionPrices(house);
  const { prices, server } = priceState;
  const icons = useWowIconFile();
  const [loadFresh] = useLoadFreshWowPricesMutation();
  const [openSheet, setOpenSheet] = useState<"filters" | "sort" | null>(null);
  const [opened, setOpened] = useState<{ item: AuctionPrice; isOpen: boolean } | null>(null);
  // The count and the house are read out for what the reader changed, not when the screen opens.
  const [hasInteracted, setHasInteracted] = useState(false);
  const [switchedTo, setSwitchedTo] = useState<string | undefined>(undefined);

  // The field takes each letter at once; the thousands of rows follow when there's time.
  const searched = useDeferredValue(text);
  const deferred = useDeferredValue(filters);
  const applied = useMemo(() => phoneAuctionFilters({ ...deferred, query: searched }), [deferred, searched]);
  const needsIcons = applied.qualities.length > 0 || applied.sort === "quality";
  const status = auctionListStatus({ prices: priceState.status, hasPrices: (prices?.byId.size ?? 0) > 0, needsIcons, icons: icons.status });
  const iconFile = icons.status === "ready" ? icons.data : null;
  const context = useMemo(() => phoneAuctionContext(iconFile ? (id) => itemQuality(id, iconFile) : NO_QUALITY), [iconFile]);
  const items = useMemo(
    () => (status === "ready" && prices ? lookupAuctionItems(prices.byId, null, applied, context).items : NO_ITEMS),
    [status, prices, applied, context],
  );

  const chips = auctionFilterChips(filters);
  const hasQuery = text.trim() !== "";
  const clearLabel = clearSearchLabel(hasQuery, chips.length > 0);
  const houseLabel = prices ? priceHouseLabel(prices) : "";
  const count = status === "ready" ? auctionResultsCountText(items.length, hasQuery || chips.length > 0, null) : undefined;
  // A count that changes before the delay (the next letter, a list still loading) is never read.
  useAnnouncement(hasInteracted ? count : undefined, "polite", { delayMs: ITEM_COUNT_ANNOUNCE_DELAY_MS });
  useAnnouncement(switchedTo, "polite", { delayMs: ITEM_COUNT_ANNOUNCE_DELAY_MS });

  const priceHouse = useMemo(() => ({ server, faction: house }), [server, house]);
  const { refreshControl } = useRefresh(async () => {
    try {
      await loadFresh(priceHouse).unwrap();
    } catch {
      showToast(AUCTION_MESSAGES.pullFailed, "error");
    }
  }, undefined);

  function changeFilters(patch: Partial<AuctionFilters>) {
    setHasInteracted(true);
    onFilters(patch);
  }

  function changeText(next: string) {
    setHasInteracted(true);
    onTextChange(next);
  }

  function chooseHouse(next: PriceFaction) {
    Keyboard.dismiss();
    setSwitchedTo(AUCTION_MESSAGES.houseAnnouncement(PRICE_FACTION_LABEL[next]));
    onHouseChange(next);
  }

  function open(sheet: "filters" | "sort") {
    // Left up, the search field's keyboard comes back over the screen when the sheet closes (Android).
    Keyboard.dismiss();
    setOpenSheet(sheet);
  }

  const openItem = useCallback((item: AuctionPrice) => {
    Keyboard.dismiss();
    setOpened({ item, isOpen: true });
  }, []);

  function clearFilters() {
    setHasInteracted(true);
    onClearFilters();
  }

  /** Drops what the button names: the search words (the link's search too: it is told once, and cleared on purpose), the filters in use, or both. */
  function clearAll() {
    if (hasQuery) {
      changeText("");
      changeFilters({ query: "" });
    }
    if (chips.length > 0) clearFilters();
  }

  function clearSearch() {
    changeText("");
    changeFilters({ query: "" });
  }

  const emptyMessage =
    status === "noPrices" ? noPricesText(houseLabel) : auctionEmptyMessage({ query: text, active: chips.map(({ kind, label }) => ({ group: kind, label })), professionLabel: null });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        ListEmptyComponent={
          <AuctionListEmpty
            clearLabel={clearLabel}
            icons={icons}
            message={emptyMessage}
            onClear={clearAll}
            onRetryPrices={priceState.retry}
            status={status === "ready" ? "empty" : status}
          />
        }
        ListFooterComponent={
          <View style={{ paddingTop: spacing.lg }}>
            <WowScreenFooter />
          </View>
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
            <HouseSwitch onChange={chooseHouse} value={house} />
            <PriceStatusLine faction={house} withoutPrices={AUCTION_MESSAGES.withoutPrices} />
            <PriceRefreshButton house={priceHouse} key={house} />
            <View testID={AUCTION_TEST_IDS.search}>
              <SearchField
                accessibilityLabel={AUCTION_LIST_COPY.searchLabel}
                onChangeText={changeText}
                onClear={clearSearch}
                placeholder={AUCTION_LIST_COPY.searchPlaceholder}
                value={text}
              />
            </View>
            <AuctionFilterBar chips={chips} onChange={changeFilters} onOpenFilters={() => open("filters")} onOpenSort={() => open("sort")} sort={filters.sort} />
            <AuctionCount count={count} isPending={status === "loading"} />
            {/* Up here: below thousands of items it would never be found. */}
            <AboutPageRow paragraphs={AUCTION_NOTE.paragraphs} title={AUCTION_NOTE.title} />
          </View>
        }
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }}
        data={items}
        removeClippedSubviews
        {...AUCTION_LIST_WINDOW}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => String(item.itemId)}
        refreshControl={refreshControl}
        renderItem={({ item }) => <AuctionRow icons={iconFile} item={item} onPress={openItem} />}
        style={{ backgroundColor: colors.background }}
        testID={AUCTION_TEST_ID}
      />
      <AuctionFiltersSheet
        activeCount={chips.length}
        filters={filters}
        isOpen={openSheet === "filters"}
        onChange={changeFilters}
        onClear={clearFilters}
        onClose={() => setOpenSheet(null)}
      />
      <AuctionSortSheet current={filters.sort} isOpen={openSheet === "sort"} onClose={() => setOpenSheet(null)} onSelect={(sort) => changeFilters({ sort })} />
      {opened && prices ? (
        <ItemSheet
          isOpen={opened.isOpen}
          itemId={opened.item.itemId}
          name={itemLabel(opened.item.name, opened.item.itemId)}
          onRequestClose={() => setOpened({ ...opened, isOpen: false })}
        >
          <AuctionPriceBlock item={prices.byId.get(opened.item.itemId) ?? opened.item} prices={prices} />
        </ItemSheet>
      ) : null}
    </View>
  );
}
