import { useToast } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { LIST_PARAM, SEARCH_PARAM } from "@myquicklist/api-client/constants/listsSearchParams";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { FOCUS_PARAM, FOCUS_SEARCH, NAME_ROUTE_PARAM } from "../constants/widgetLinks";
import type { ListsParams } from "../types/ListsParams";
import { findListByName } from "../utils/findListByName";

/**
 * What a widget link asks of Lists, read from the route and cleared once done, so the next link counts again.
 * `name` (a list named in the widget's settings) opens that list once the lists have loaded, or says it wasn't
 * found and stays on the Lists tab. `focus=search` returns a number that changes each time the search field
 * should take the cursor.
 */
export function useListLinks(params: ListsParams, lists: readonly QuickList[] | undefined, loadFailed: boolean): number {
  const { showToast } = useToast();
  const [searchFocusCount, setSearchFocusCount] = useState(0);
  const [lastFocus, setLastFocus] = useState<string | undefined>(undefined);
  const name = params[NAME_ROUTE_PARAM];
  const focus = params[FOCUS_PARAM];

  useEffect(() => {
    if (name === undefined) return;
    if (lists === undefined && !loadFailed) return;
    const found = lists === undefined ? undefined : findListByName(lists, name);
    if (found !== undefined) {
      router.setParams({ [LIST_PARAM]: found.id, [SEARCH_PARAM]: undefined, [NAME_ROUTE_PARAM]: undefined });
      return;
    }
    // The lists didn't load: the screen already says so, and the name could still be right.
    if (lists !== undefined) showToast(LISTS_COPY.listNotFound, "error");
    router.setParams({ [NAME_ROUTE_PARAM]: undefined });
  }, [name, lists, loadFailed, showToast]);

  // Counted while rendering, as React asks for state that follows a prop; the effect then clears the param.
  if (focus !== lastFocus) {
    setLastFocus(focus);
    if (focus === FOCUS_SEARCH) setSearchFocusCount((count) => count + 1);
  }
  useEffect(() => {
    if (focus === FOCUS_SEARCH) router.setParams({ [FOCUS_PARAM]: undefined });
  }, [focus]);

  return searchFocusCount;
}
