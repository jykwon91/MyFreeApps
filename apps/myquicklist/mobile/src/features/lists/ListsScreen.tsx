import { SearchField, useRefresh, useTheme } from "@platform/mobile";
import { useDebouncedValue } from "@platform/core/hooks/useDebouncedValue";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { LIST_PARAM, SEARCH_DEBOUNCE_MS, SEARCH_PARAM } from "@myquicklist/api-client/constants/listsSearchParams";
import { useStableTabOrder } from "@myquicklist/api-client/hooks/useStableTabOrder";
import { useGetListsQuery } from "@myquicklist/api-client/store/listsApi";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { listsById } from "@myquicklist/api-client/utils/listsById";
import { selectedListId } from "@myquicklist/api-client/utils/orderListTabs";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { TEST_IDS } from "../../constants/testIds";
import { useActiveScreen } from "../../hooks/useActiveScreen";
import { useAnnouncer } from "../../hooks/useAnnouncer";
import { useDeferredDelete } from "../../hooks/useDeferredDelete";
import { useListsListings } from "../../hooks/useListsListings";
import type { ListingFrame } from "../../types/ListingFrame";
import type { ListsParams } from "../../types/ListsParams";
import ListsBody from "./ListsBody";

const NO_LISTS: readonly QuickList[] = [];

/**
 * Every list as a segment and a search over all of them, held in the route's
 * params like the web's URL (?list=<id>&q=<text>). Both change in place, so
 * Back leaves the tab. With no list chosen the first segment is, and the
 * order holds while counts change (see useStableTabOrder). Pull to refresh.
 */
export default function ListsScreen() {
  const { colors, spacing } = useTheme();
  const params = useLocalSearchParams<ListsParams>();
  const listsQuery = useGetListsQuery();
  const [reloadKey, setReloadKey] = useState(0);
  const [searchText, setSearchText] = useState(params[SEARCH_PARAM] ?? "");
  const query = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS).trim();
  const requestedId = params[LIST_PARAM] ?? null;
  const lists = listsQuery.data ?? NO_LISTS;
  const tabs = useStableTabOrder(lists, reloadKey);
  const byId = useMemo(() => listsById(lists), [lists]);
  const selectedId = selectedListId(tabs, requestedId);
  const selected = selectedId === null ? undefined : byId.get(selectedId);

  const isActive = useActiveScreen();
  const announce = useAnnouncer(isActive);
  const listings = useListsListings(selected, query, byId, { announce, isActive });
  const { hiddenIds, requestDelete } = useDeferredDelete();
  const stalledIds = query === "" ? listings.open.stalledIds : listings.search.stalledIds;
  const frame: ListingFrame = useMemo(
    () => ({ rows: { lists, listsById: byId, stalledIds, requestDelete }, hiddenIds }),
    [lists, byId, stalledIds, requestDelete, hiddenIds],
  );

  useEffect(() => {
    if ((params[SEARCH_PARAM] ?? "") === query) return;
    router.setParams({ [SEARCH_PARAM]: query === "" ? undefined : query });
  }, [query, params]);

  useEffect(() => {
    if (selectedId === null || requestedId === selectedId || query !== "") return;
    router.setParams({ [LIST_PARAM]: selectedId });
  }, [selectedId, requestedId, query]);

  const selectList = useCallback((listId: string) => {
    setSearchText("");
    router.setParams({ [LIST_PARAM]: listId, [SEARCH_PARAM]: undefined });
  }, []);

  const { refetch: refetchLists } = listsQuery;
  const { refresh: refreshListings } = listings;
  const reload = useCallback(() => Promise.all([refetchLists(), refreshListings()]), [refetchLists, refreshListings]);
  const { refreshControl } = useRefresh(reload, listsQuery.error);

  function retryLists(): void {
    setReloadKey((key) => key + 1);
    void refetchLists();
  }

  return (
    <ScrollView
      contentContainerStyle={{ paddingVertical: spacing.md, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <View style={{ paddingHorizontal: spacing.lg }} testID={TEST_IDS.listsSearch}>
        <SearchField
          accessibilityLabel={LISTS_COPY.searchLabel}
          onChangeText={setSearchText}
          onClear={() => setSearchText("")}
          placeholder={LISTS_COPY.searchLabel}
          value={searchText}
        />
      </View>
      <ListsBody
        frame={frame}
        isError={listsQuery.isError}
        isLoading={listsQuery.isLoading}
        isRetrying={listsQuery.isFetching}
        lists={listsQuery.data}
        listings={listings}
        onRetry={retryLists}
        onSelect={selectList}
        query={query}
        selected={selected}
        tabs={tabs}
      />
    </ScrollView>
  );
}
