import { useCallback, useEffect, useMemo } from "react";
import { useLiveSearchParams } from "@platform/ui";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { useGetListsQuery } from "@myquicklist/api-client/store/listsApi";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { listsById } from "@myquicklist/api-client/utils/listsById";
import { orderListTabs, selectedListId } from "@myquicklist/api-client/utils/orderListTabs";
import LiveRegion from "@/components/LiveRegion";
import ListSearchBox from "@/features/lists/ListSearchBox";
import ListsContent from "@/features/lists/ListsContent";
import { useLiveAnnouncer } from "@/hooks/useLiveAnnouncer";
import { LIST_PARAM, SEARCH_PARAM } from "@/constants/listsSearchParams";

const NO_LISTS: readonly QuickList[] = [];

/**
 * Every list as a tab (?list=<id>, each change a history entry) and a search
 * over all of them (?q=, replacing the entry as it's typed). With no list in
 * the URL the first tab is chosen and written in, so it stays put while the
 * counts that ordered the tabs change.
 */
export default function Lists() {
  const [params, setParams] = useLiveSearchParams();
  const listsQuery = useGetListsQuery();
  const { message, announce } = useLiveAnnouncer();
  const query = (params.get(SEARCH_PARAM) ?? "").trim();
  const requestedId = params.get(LIST_PARAM);
  const lists = listsQuery.data ?? NO_LISTS;
  const tabs = useMemo(() => orderListTabs(lists), [lists]);
  const byId = useMemo(() => listsById(lists), [lists]);
  const selectedId = selectedListId(lists, requestedId);
  const selected = selectedId === null ? undefined : byId.get(selectedId);

  useEffect(() => {
    if (selectedId === null || requestedId === selectedId || query !== "") return;
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set(LIST_PARAM, selectedId);
        return next;
      },
      { replace: true },
    );
  }, [selectedId, requestedId, query, setParams]);

  const selectList = useCallback(
    (listId: string) =>
      setParams((previous) => {
        const next = new URLSearchParams(previous);
        next.set(LIST_PARAM, listId);
        next.delete(SEARCH_PARAM);
        return next;
      }),
    [setParams],
  );

  const changeQuery = useCallback(
    (value: string) =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (value === "") next.delete(SEARCH_PARAM);
          else next.set(SEARCH_PARAM, value);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{LISTS_COPY.heading}</h1>
      <ListSearchBox query={query} onQueryChange={changeQuery} />
      <ListsContent
        lists={listsQuery.data}
        tabs={tabs}
        listsById={byId}
        selected={selected}
        query={query}
        isLoading={listsQuery.isLoading}
        isError={listsQuery.isError}
        isRetrying={listsQuery.isFetching}
        onRetry={() => void listsQuery.refetch()}
        onSelect={selectList}
        announce={announce}
      />
      <LiveRegion message={message} />
    </div>
  );
}
