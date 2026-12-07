import type { SortDirection } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemSortDirection";
import type { ItemSortKey } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemSortKey";
import { ITEM_SORT_CHOICES } from "../constants/wowItems";
import type { ItemSortChoice } from "../types/ItemSortChoice";

/** The Sort sheet's value for a choice. */
export function itemSortChoiceValue(choice: Pick<ItemSortChoice, "sort" | "direction">): string {
  return `${choice.sort}:${choice.direction}`;
}

/** The choice for an order in use; every sort the list can have is one of them. */
export function itemSortChoiceFor(sort: ItemSortKey, direction: SortDirection): ItemSortChoice {
  return ITEM_SORT_CHOICES.find((choice) => choice.sort === sort && choice.direction === direction) ?? ITEM_SORT_CHOICES[0];
}
