import type { SortDirection } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemSortDirection";
import type { ItemSortKey } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemSortKey";

/** One way the item list can be ordered: a sort and the way it runs. */
export interface ItemSortChoice {
  sort: ItemSortKey;
  direction: SortDirection;
  label: string;
}
