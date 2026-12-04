import type { ClientItem } from "../clientItem";
import type { ItemPageFacts } from "./itemPageFacts";

/** What an item-name tooltip shows: the item and its Forever facts (bind line). */
export interface ItemTooltipData {
  item: ClientItem;
  facts: ItemPageFacts;
}
