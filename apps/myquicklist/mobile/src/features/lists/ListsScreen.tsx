import { useRefresh, useTheme } from "@platform/mobile";
import { useDebouncedValue } from "@platform/core/hooks/useDebouncedValue";
import { LIST_PARAM, SEARCH_DEBOUNCE_MS, SEARCH_PARAM } from "@myquicklist/api-client/constants/listsSearchParams";
import { useStableTabOrder } from "@myquicklist/api-client/hooks/useStableTabOrder";
import { useGetListsQuery } from "@myquicklist/api-client/store/listsApi";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { listsById } from "@myquicklist/api-client/utils/listsById";
import { selectedListId } from "@myquicklist/api-client/utils/orderListTabs";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SectionList } from "react-native";
import { KEYBOARD_DISMISS_MODE } from "../../constants/keyboard";
import { TEST_IDS } from "../../constants/testIds";
import { useActiveScreen } from "../../hooks/useActiveScreen";
import { useAnnouncer } from "../../hooks/useAnnouncer";
import { useDeferredDelete } from "../../hooks/useDeferredDelete";
import { useEntryActions } from "../../hooks/useEntryActions";
import { useEntrySheet } from "../../hooks/useEntrySheet";
import { useListLinks } from "../../hooks/useListLinks";
import { useListsListings } from "../../hooks/useListsListings";
import type { EntryRowContext } from "../../types/EntryRowContext";
import type { ListingSection } from "../../types/ListingSection";
import type { ListsParams } from "../../types/ListsParams";
import { listsSections } from "../../utils/listsSections";
import EntryRow from "../entries/EntryRow";
import EntrySheets from "../entries/EntrySheets";
import ListingSectionFooter from "./ListingSectionFooter";
import OfflineBanner from "../outbox/OfflineBanner";
import { useOutbox } from "../outbox/useOutbox";
import ListingSectionHeader from "./ListingSectionHeader";
import ListsHeader from "./ListsHeader";

const NO_LISTS: readonly QuickList[] = [];

/**
 * Every list as a segment and a search over all of them, held in the route's
 * params like the web's URL (?list=<id>&q=<text>). Both change in place, so
 * Back leaves the tab. With no list chosen the first segment is, and the
 * order holds while counts change (see useStableTabOrder). The notes are one
 * virtualised list (open, then done); pull to refresh, drag to lower the keyboard.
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
  const { waitingStates } = useOutbox();
  const actions = useEntryActions(byId);
  const sheet = useEntrySheet();
  const stalledIds = query === "" ? listings.open.stalledIds : listings.search.stalledIds;
  const context: EntryRowContext = useMemo(
    () => ({ lists, listsById: byId, stalledIds, waitingStates, actions, requestDelete, openSheet: sheet.open }),
    [lists, byId, stalledIds, waitingStates, actions, requestDelete, sheet.open],
  );
  const sections = listsSections(listsQuery.data !== undefined, query, selected, listings, hiddenIds);
  const rows = sections.flatMap((section) => section.data);

  useEffect(() => {
    if ((params[SEARCH_PARAM] ?? "") === query) return;
    router.setParams({ [SEARCH_PARAM]: query === "" ? undefined : query });
  }, [query, params]);

  useEffect(() => {
    if (selectedId === null || requestedId === selectedId || query !== "") return;
    router.setParams({ [LIST_PARAM]: selectedId });
  }, [selectedId, requestedId, query]);

  const searchFocusCount = useListLinks(params, listsQuery.data, listsQuery.isError);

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
    <>
      <OfflineBanner />
      <SectionList<Entry, ListingSection>
        ListHeaderComponent={
          <ListsHeader
            isError={listsQuery.isError}
            isRetrying={listsQuery.isFetching}
            isSearching={query !== ""}
            lists={listsQuery.data}
            onRetry={retryLists}
            onSearchText={setSearchText}
            onSelect={selectList}
            searchFocusCount={searchFocusCount}
            searchText={searchText}
            selected={selected}
            tabs={tabs}
          />
        }
        contentContainerStyle={{ paddingVertical: spacing.md }}
        keyExtractor={(entry) => entry.client_id}
        keyboardDismissMode={KEYBOARD_DISMISS_MODE}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
        renderItem={({ item }) => <EntryRow context={context} entry={item} />}
        renderSectionFooter={({ section }) => <ListingSectionFooter list={selected} listings={listings} query={query} section={section} />}
        renderSectionHeader={({ section }) => <ListingSectionHeader list={selected} listings={listings} section={section} />}
        sections={sections}
        stickySectionHeadersEnabled={false}
        style={{ flex: 1, backgroundColor: colors.background }}
        testID={query === "" ? TEST_IDS.listEntries : TEST_IDS.searchResults}
      />
      <EntrySheets context={context} entries={rows} isOpen={sheet.isOpen} onClose={sheet.close} target={sheet.target} />
    </>
  );
}
