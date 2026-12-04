import { useCallback, useMemo } from "react";
import { useWowSearchParams } from "./useWowSearchParams";
import {
  PROFESSION_SEARCH_DEBOUNCE_MS,
  PROFESSION_SEARCH_PARAM,
  PROFESSION_TIER_PARAM,
} from "../data/professions/professionTiers/viewParams";
import { useDebouncedSearchParam } from "./useDebouncedSearchParam";
import { WRIT_DEALS_PARAM, WRIT_LOCATION_PARAM } from "../data/professions/writs/writParams";
import { nextSort } from "../lib/professionTiers/nextSort";
import { writViewFromParams, writViewToParams } from "../lib/writs/writViewParams";
import type { WritFilters } from "../types/writs/writFilters";
import type { WritSort } from "../types/writs/writSort";
import type { WritSortKey } from "../types/writs/writSortKey";
import type { DebouncedSearchParam } from "../types/debouncedSearchParam";
import type { WritView } from "../types/writs/writView";

export interface WritViewState {
  view: WritView;
  setFilters: (patch: Partial<WritFilters>) => void;
  setSort: (sort: WritSort) => void;
  /** A header click: the same column flips its direction, another starts low to high. */
  toggleSort: (key: WritSortKey) => void;
  clearFilters: () => void;
  /** The search box: typed text, debounced into `?q=`. */
  search: DebouncedSearchParam;
}

/**
 * The writs page's filters and order, kept in the link (`?tier=`, `?loc=`, `?deals=`, `?q=`, `?sort=`, `?dir=`) so a view
 * can be shared and Back returns to it. Changes replace the history entry, so Back leaves the page.
 */
export function useWritView(knownLocations: readonly string[]): WritViewState {
  const [params, setParams] = useWowSearchParams();
  const search = useDebouncedSearchParam(PROFESSION_SEARCH_PARAM, PROFESSION_SEARCH_DEBOUNCE_MS);
  const { setText } = search;
  const view = useMemo(() => writViewFromParams(params, knownLocations), [params, knownLocations]);

  const update = useCallback(
    (change: (current: WritView) => WritView) => {
      setParams((prev) => writViewToParams(prev, change(writViewFromParams(prev, knownLocations))), { replace: true });
    },
    [setParams, knownLocations],
  );

  const setFilters = useCallback((patch: Partial<WritFilters>) => update((v) => ({ ...v, filters: { ...v.filters, ...patch } })), [update]);
  const setSort = useCallback((sort: WritSort) => update((v) => ({ ...v, sort })), [update]);
  const toggleSort = useCallback((key: WritSortKey) => update((v) => ({ ...v, sort: nextSort(v.sort, key) })), [update]);
  const clearFilters = useCallback(() => {
    // Empty the box too: typed text not yet in the link would otherwise be written back by the debounce.
    setText("");
    setParams(
      (prev) => {
        for (const name of [PROFESSION_TIER_PARAM, WRIT_LOCATION_PARAM, WRIT_DEALS_PARAM, PROFESSION_SEARCH_PARAM]) prev.delete(name);
        return prev;
      },
      { replace: true },
    );
  }, [setParams, setText]);

  return { view, setFilters, setSort, toggleSort, clearFilters, search };
}
