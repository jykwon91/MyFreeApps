import type { ItemBrowserFilters } from "./itemBrowserFilters";
import type { ItemBrowserView } from "./itemBrowserView";
import type { SortDirection } from "./itemSortDirection";
import type { ItemSortKey } from "./itemSortKey";

/** Everything the item browser keeps in the URL. */
export interface ItemBrowserQuery {
  filters: ItemBrowserFilters;
  sort: ItemSortKey;
  direction: SortDirection;
  view: ItemBrowserView;
  /** How many pages of results "Show more" has opened (1 = the first page). */
  pages: number;
}
