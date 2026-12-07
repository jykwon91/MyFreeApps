import { useCallback, useMemo } from "react";
import { useWowSearchParams } from "./useWowSearchParams";
import {
  PROFESSION_SEARCH_PARAM,
  PROFESSION_TIER_PARAM,
} from "../data/professions/professionTiers/viewParams";
import { crateViewFromParams, crateViewToParams } from "../lib/crates/crateViewParams";
import { nextSort } from "../lib/professionTiers/nextSort";
import type { CrateFilters } from "../types/crates/crateFilters";
import type { CrateSort } from "../types/crates/crateSort";
import type { CrateSortKey } from "../types/crates/crateSortKey";
import type { CrateView } from "../types/crates/crateView";

export interface CrateViewState {
  view: CrateView;
  setFilters: (patch: Partial<CrateFilters>) => void;
  setSort: (sort: CrateSort) => void;
  /** A header click: the same column flips its direction, another starts low to high. */
  toggleSort: (key: CrateSortKey) => void;
  clearFilters: () => void;
}

/**
 * The crates page's filter and order, kept in the link (`?tier=`, `?q=`, `?sort=`, `?dir=`) so a view can be shared and
 * Back returns to it. Changes replace the history entry, so Back leaves the page. The search box is the page's own
 * (`useDebouncedSearchParam` on the web); `clearFilters` removes `?q=` and the page empties its box.
 */
export function useCrateView(): CrateViewState {
  const [params, setParams] = useWowSearchParams();
  const view = useMemo(() => crateViewFromParams(params), [params]);

  const update = useCallback(
    (change: (current: CrateView) => CrateView) => {
      setParams((prev) => crateViewToParams(prev, change(crateViewFromParams(prev))), { replace: true });
    },
    [setParams],
  );

  const setFilters = useCallback((patch: Partial<CrateFilters>) => update((v) => ({ ...v, filters: { ...v.filters, ...patch } })), [update]);
  const setSort = useCallback((sort: CrateSort) => update((v) => ({ ...v, sort })), [update]);
  const toggleSort = useCallback((key: CrateSortKey) => update((v) => ({ ...v, sort: nextSort(v.sort, key) })), [update]);
  const clearFilters = useCallback(() => {
    setParams(
      (prev) => {
        prev.delete(PROFESSION_TIER_PARAM);
        prev.delete(PROFESSION_SEARCH_PARAM);
        return prev;
      },
      { replace: true },
    );
  }, [setParams]);

  return { view, setFilters, setSort, toggleSort, clearFilters };
}
