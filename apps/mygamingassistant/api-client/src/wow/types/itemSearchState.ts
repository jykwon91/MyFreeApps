import type { ItemSlot } from "../data/itemSlots";
import type { ClientItem } from "../types/clientItem";
import type { ItemSearchResult } from "./itemSearchResult";

export interface ItemSearchState {
  query: string;
  setQuery: (query: string) => void;
  slot: ItemSlot | null;
  setSlot: (slot: ItemSlot | null) => void;
  classOnly: boolean;
  setClassOnly: (on: boolean) => void;
  /** What was last searched for (the query once typing paused). */
  debounced: string;
  /** The query is long enough to search for. */
  searchable: boolean;
  result: ItemSearchResult;
  /** The results shown so far (a page, then more). */
  shown: readonly ClientItem[];
  /** Results not shown yet. */
  remaining: number;
  showMore: () => void;
  /** Ids of results that look the same, to tell apart by item id. */
  ambiguousIds: ReadonlySet<number>;
  /** When the filters leave nothing: how many matches they hide. */
  hiddenByFilters: number;
  clearFilters: () => void;
  /** Changes whenever a new search starts (a caller resets what it keeps per search). */
  searchKey: string;
}
