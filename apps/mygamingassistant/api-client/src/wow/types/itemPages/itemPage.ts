import type { ClientItem } from "../clientItem";
import type { ItemPageFacts } from "./itemPageFacts";
import type { ItemPageSources } from "./itemPageSources";

/** Everything one item page shows. */
export interface ItemPage {
  item: ClientItem;
  facts: ItemPageFacts;
  sources: ItemPageSources;
  clientBuild: string;
}
