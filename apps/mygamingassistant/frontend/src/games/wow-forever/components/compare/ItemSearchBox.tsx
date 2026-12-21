import { useId, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import ItemSearchFilters from "@/games/wow-forever/components/compare/ItemSearchFilters";
import ItemSearchHint from "@/games/wow-forever/components/compare/ItemSearchHint";
import ItemSearchNoResults from "@/games/wow-forever/components/compare/ItemSearchNoResults";
import ItemSearchResults from "@/games/wow-forever/components/compare/ItemSearchResults";
import ItemSearchSkeleton from "@/games/wow-forever/components/compare/ItemSearchSkeleton";
import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { findClass, type WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { EXAMPLE_ITEM_IDS } from "@mygamingassistant/api-client/wow/data/itemSearchConfig";
import type { WeightBracket } from "@mygamingassistant/api-client/wow/data/weights/statWeights";
import type { ClientItemsState } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import { useItemSearch } from "@mygamingassistant/api-client/wow/hooks/useItemSearch";
import { exampleItemNames } from "@mygamingassistant/api-client/wow/lib/itemSearch";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { ClientItemList } from "@mygamingassistant/api-client/wow/types/clientItemList";
import type { ItemSearchSlotLimit } from "@mygamingassistant/api-client/wow/types/itemSearchSlotLimit";

interface ItemSearchBoxProps {
  state: ClientItemsState;
  classId: WowClassId;
  bracket: WeightBracket;
  placeholder: string;
  onPick: (record: ClientItem, list: ClientItemList) => void;
  /** Shown in place of results when the item list didn't load. */
  loadError: ReactNode;
  /** Search only items that fit one slot; the slot and class filters are then fixed and hidden. */
  slotLimit?: ItemSearchSlotLimit;
  /** Told what's typed, for a caller that acts on the query (Compare's "Enter it by hand"). */
  onQueryChange?: (query: string) => void;
  inputRef?: Ref<HTMLInputElement>;
  autoFocus?: boolean;
}

/** The item-name search over the Forever game files: a combobox, its filters and the results listbox. */
export default function ItemSearchBox({
  state,
  classId,
  bracket,
  placeholder,
  onPick,
  loadError,
  slotLimit,
  onQueryChange,
  inputRef,
  autoFocus = false,
}: ItemSearchBoxProps) {
  const baseId = useId();
  const listId = `${baseId}-results`;
  const [activeIndex, setActiveIndex] = useState(-1);
  const className = findClass(classId)?.name ?? classId;
  const list = state.status === "ready" ? state.list : null;
  const search = useItemSearch(list, classId, bracket, slotLimit);
  const { query, slot, classOnly, searchable, result, shown, debounced } = search;

  // A new search starts with nothing highlighted.
  const [lastSearchKey, setLastSearchKey] = useState(search.searchKey);
  if (search.searchKey !== lastSearchKey) {
    setLastSearchKey(search.searchKey);
    setActiveIndex(-1);
  }

  function changeQuery(next: string) {
    search.setQuery(next);
    onQueryChange?.(next);
  }

  function pick(record: ClientItem) {
    if (list) onPick(record, list);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && shown.length > 0) {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, shown.length - 1));
    } else if (e.key === "ArrowUp" && shown.length > 0) {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && activeIndex >= 0 && shown[activeIndex]) {
      e.preventDefault();
      pick(shown[activeIndex]);
    } else if (e.key === "Escape") {
      if (activeIndex >= 0) setActiveIndex(-1);
      else if (query) changeQuery("");
    }
  }

  const optionId = (record: ClientItem) => `${baseId}-option-${record.id}`;
  const active = activeIndex >= 0 ? shown[activeIndex] : undefined;
  const expanded = shown.length > 0;

  let status = "";
  if (state.status === "loading") status = COMPARE_COPY.searchStatusLoading;
  else if (state.status === "ready" && searchable) status = COMPARE_COPY.searchCount(result.items.length, result.fuzzy);

  return (
    <>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">{COMPARE_COPY.searchNameLabel}</span>
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-activedescendant={active ? optionId(active) : undefined}
          aria-describedby={`${baseId}-status`}
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          value={query}
          placeholder={placeholder}
          onChange={(e) => changeQuery(e.target.value)}
          onKeyDown={onKeyDown}
          className="border rounded-md px-3 py-2 text-base min-h-[44px] w-full bg-card"
        />
      </label>
      {slotLimit ? (
        <p className="text-xs text-muted-foreground">{slotLimit.label}</p>
      ) : (
        <ItemSearchFilters
          idPrefix={baseId}
          slot={slot}
          onSlotChange={search.setSlot}
          className={className}
          classOnly={classOnly}
          onClassOnlyChange={search.setClassOnly}
        />
      )}
      <p id={`${baseId}-status`} className="text-xs text-muted-foreground" aria-live="polite">
        {status}
      </p>
      {state.status === "loading" ? <ItemSearchSkeleton /> : null}
      {state.status === "error" ? loadError : null}
      {list && !searchable ? (
        <ItemSearchHint tooShort={query.trim() !== ""} exampleNames={exampleItemNames(list, EXAMPLE_ITEM_IDS)} />
      ) : null}
      {list && searchable && !slotLimit && classOnly && result.hiddenByClass > 0 ? (
        <p className="text-xs text-muted-foreground">
          {COMPARE_COPY.hiddenByClass(result.hiddenByClass, className)}{" "}
          <button type="button" className="underline underline-offset-2" onClick={() => search.setClassOnly(false)}>
            {COMPARE_COPY.showHidden}
          </button>
        </p>
      ) : null}
      {list && searchable && result.items.length === 0 ? (
        <ItemSearchNoResults
          query={debounced.trim()}
          hiddenCount={search.hiddenByFilters}
          filtersActive={search.hiddenByFilters > 0}
          onClearFilters={search.clearFilters}
        />
      ) : null}
      {expanded ? (
        <ItemSearchResults
          listId={listId}
          optionId={optionId}
          shown={shown}
          total={result.items.length}
          activeIndex={activeIndex}
          ambiguousIds={search.ambiguousIds}
          onPick={pick}
          onShowMore={search.showMore}
        />
      ) : null}
    </>
  );
}
