import type { ASK_CARD } from "../../data/ask/askCardKinds";
import type { ClientItem } from "../clientItem";

/** `search_items`: items by name, each linking to its item page. */
export interface AskItemsCard {
  kind: typeof ASK_CARD.items;
  query: string;
  items: ClientItem[];
  total: number;
}
