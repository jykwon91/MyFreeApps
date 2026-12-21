import { useMemo, useState } from "react";
import { useDebouncedValue } from "@platform/core/hooks/useDebouncedValue";
import type { WowClassId } from "../data/classes";
import {
  FIRST_RESULT_COUNT,
  ITEM_SEARCH_DEBOUNCE_MS,
  MIN_ITEM_QUERY_LENGTH,
  MORE_RESULTS_STEP,
} from "../data/itemSearchConfig";
import type { ItemSlot } from "../data/itemSlots";
import type { WeightBracket } from "../data/weights/statWeights";
import { ambiguousItemIds, normalizeItemName, searchItems } from "../lib/itemSearch";
import type { ClientItemList } from "../types/clientItemList";
import type { ItemSearchFilters } from "../types/itemSearchFilters";
import type { ItemSearchResult } from "../types/itemSearchResult";
import type { ItemSearchSlotLimit } from "../types/itemSearchSlotLimit";
import type { ItemSearchState } from "../types/itemSearchState";

const NO_RESULT: ItemSearchResult = { items: [], fuzzy: false, hiddenByClass: 0 };

/**
 * The item-name search over the game-file list: the typed name, the slot and class filters, and how many results show.
 * With `slotLimit` the slot and class filters are fixed by it. The list is null while it loads or if it didn't.
 */
export function useItemSearch(list: ClientItemList | null, classId: WowClassId, bracket: WeightBracket, slotLimit?: ItemSearchSlotLimit): ItemSearchState {
  const [query, setQuery] = useState("");
  const [slot, setSlot] = useState<ItemSlot | null>(null);
  const [classOnly, setClassOnly] = useState(true);
  const [shownCount, setShownCount] = useState(FIRST_RESULT_COUNT);
  const debounced = useDebouncedValue(query, ITEM_SEARCH_DEBOUNCE_MS);

  const searchable = normalizeItemName(debounced).length >= MIN_ITEM_QUERY_LENGTH;
  const filters = useMemo<ItemSearchFilters>(
    () =>
      slotLimit
        ? { slot: null, usableBy: classId, bracket, fits: slotLimit.fits }
        : { slot, usableBy: classOnly ? classId : null, bracket },
    [slotLimit, slot, classOnly, classId, bracket],
  );
  const result = useMemo(
    () => (list && searchable ? searchItems(list, debounced, filters) : NO_RESULT),
    [list, searchable, debounced, filters],
  );
  const ambiguousIds = useMemo(() => ambiguousItemIds(result.items), [result]);
  const hiddenByFilters = useMemo(() => {
    if (slotLimit || !list || !searchable || result.items.length > 0 || (slot === null && !classOnly)) return 0;
    return searchItems(list, debounced, { slot: null, usableBy: null, bracket }).items.length;
  }, [slotLimit, list, searchable, result, slot, classOnly, debounced, bracket]);

  // A new search starts back at the first page.
  const searchKey = `${debounced}|${slot}|${classOnly}|${classId}|${bracket}|${slotLimit?.label ?? ""}`;
  const [lastSearchKey, setLastSearchKey] = useState(searchKey);
  if (searchKey !== lastSearchKey) {
    setLastSearchKey(searchKey);
    setShownCount(FIRST_RESULT_COUNT);
  }

  return {
    query,
    setQuery,
    slot,
    setSlot,
    classOnly,
    setClassOnly,
    debounced,
    searchable,
    result,
    shown: result.items.slice(0, shownCount),
    remaining: Math.max(0, result.items.length - shownCount),
    showMore: () => setShownCount((n) => n + MORE_RESULTS_STEP),
    ambiguousIds,
    hiddenByFilters,
    clearFilters: () => {
      setSlot(null);
      setClassOnly(false);
    },
    searchKey,
  };
}
