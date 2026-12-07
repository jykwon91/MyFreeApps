import { useDebouncedValue } from "@platform/core/hooks/useDebouncedValue";
import { ITEM_BROWSER_TEXT } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserConfig";
import { ITEM_BROWSER_COPY, itemBrowserNoteParagraphs } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserCopy";
import { useItemBrowserQuery } from "@mygamingassistant/api-client/wow/hooks/useItemBrowserQuery";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { DEFAULT_ITEM_FILTERS } from "@mygamingassistant/api-client/wow/lib/itemBrowser/itemBrowserParams";
import { filterItems } from "@mygamingassistant/api-client/wow/lib/itemBrowser/filterItems";
import { itemBrowserCountText } from "@mygamingassistant/api-client/wow/lib/itemBrowser/itemBrowserCountText";
import type { ItemIndex } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemIndex";
import { sortItems } from "@mygamingassistant/api-client/wow/lib/itemBrowser/sortItems";
import { LoadingButton, SearchField, useAnnouncement, useTheme } from "@platform/mobile";
import { useDeferredValue, useMemo, useState } from "react";
import { FlatList, Keyboard, Text, View } from "react-native";
import { ITEM_COUNT_ANNOUNCE_DELAY_MS, ITEMS_LIST_WINDOW, ITEMS_TEST_ID, ITEMS_TEST_IDS } from "../../../constants/wowItems";
import { useLinkedQuery } from "../../../hooks/useLinkedQuery";
import { clearSearchLabel } from "../../../utils/clearSearchLabel";
import { itemSortChoiceFor } from "../../../utils/itemSortChoice";
import { itemBrowserFilterChips } from "../../../utils/itemBrowserFilterChips";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenFooter from "../shared/WowScreenFooter";
import ItemFilterBar from "./ItemFilterBar";
import ItemFiltersSheet from "./ItemFiltersSheet";
import ItemRow from "./ItemRow";
import ItemSortSheet from "./ItemSortSheet";

/**
 * Every item the Forever game files have shown: search, filters and sort, then every match in one list. The filters, sort and
 * a link's search start from the route's parameters (replaced as they change); what is typed stays on the screen.
 */
export default function ItemsView({ index }: { index: ItemIndex }) {
  const { colors, spacing, fontSize } = useTheme();
  const { query, update, updateFilters, resetFilters } = useItemBrowserQuery(index.itemTypes);
  const icons = useWowIconFile();
  const [text, setText] = useLinkedQuery(query.filters.query);
  const [openSheet, setOpenSheet] = useState<"filters" | "sort" | null>(null);
  // The field takes each letter at once; the thousands of rows follow when there's time.
  const searched = useDeferredValue(text);
  const filters = useDeferredValue(query.filters);
  const result = useMemo(() => filterItems(index.items, { ...filters, query: searched }), [index.items, filters, searched]);
  const items = useMemo(() => sortItems(result.items, query.sort, query.direction), [result.items, query.sort, query.direction]);
  const hasFilters = itemBrowserFilterChips(query.filters).length > 0;
  const count = `${itemBrowserCountText(items.length)}${result.fuzzy ? ITEM_BROWSER_COPY.fuzzyNote : ""}`;
  // Read out once the typing stops, not at every letter.
  useAnnouncement(useDebouncedValue(count, ITEM_COUNT_ANNOUNCE_DELAY_MS), "polite", { onChangeOnly: true });
  const clearLabel = clearSearchLabel(text.trim() !== "", hasFilters);

  function open(sheet: "filters" | "sort") {
    // Left up, the search field's keyboard comes back over the screen when the sheet closes (Android).
    Keyboard.dismiss();
    setOpenSheet(sheet);
  }

  /** Drops the search words and the filters, the link's search too: it is told once, and cleared on purpose. */
  function clearAll() {
    setText("");
    updateFilters(DEFAULT_ITEM_FILTERS);
  }

  function clearSearch() {
    setText("");
    updateFilters({ query: "" });
  }

  return (
    <>
      <FlatList
        ListEmptyComponent={
          <View style={{ gap: spacing.sm, paddingVertical: spacing.lg }}>
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{ITEM_BROWSER_TEXT.empty}</Text>
            {clearLabel ? (
              <LoadingButton onPress={clearAll} variant="secondary">
                {clearLabel}
              </LoadingButton>
            ) : null}
          </View>
        }
        ListFooterComponent={
          <View style={{ paddingTop: spacing.lg }}>
            <WowScreenFooter />
          </View>
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
            <View testID={ITEMS_TEST_IDS.search}>
              <SearchField
                accessibilityLabel={ITEM_BROWSER_TEXT.searchLabel}
                onChangeText={setText}
                onClear={clearSearch}
                placeholder={ITEM_BROWSER_TEXT.searchPlaceholder}
                value={text}
              />
            </View>
            <ItemFilterBar
              filters={query.filters}
              onChange={updateFilters}
              onOpenFilters={() => open("filters")}
              onOpenSort={() => open("sort")}
              sort={query.sort}
              direction={query.direction}
            />
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={ITEMS_TEST_IDS.count}>
              {count}
            </Text>
            {/* Up here: below thousands of items it would never be found. */}
            <AboutPageRow paragraphs={itemBrowserNoteParagraphs(index.clientBuild)} title={ITEM_BROWSER_COPY.noteTitle} />
          </View>
        }
        contentContainerStyle={{ padding: spacing.lg }}
        data={items}
        removeClippedSubviews
        {...ITEMS_LIST_WINDOW}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => <ItemRow icons={icons.status === "ready" ? icons.data : null} item={item} />}
        style={{ backgroundColor: colors.background }}
        testID={ITEMS_TEST_ID}
      />
      <ItemFiltersSheet
        counts={result.counts}
        filters={query.filters}
        index={index}
        isOpen={openSheet === "filters"}
        onChange={updateFilters}
        onClose={() => setOpenSheet(null)}
        onReset={resetFilters}
      />
      <ItemSortSheet
        current={itemSortChoiceFor(query.sort, query.direction)}
        isOpen={openSheet === "sort"}
        onClose={() => setOpenSheet(null)}
        onSelect={({ sort, direction }) => update({ sort, direction })}
      />
    </>
  );
}
