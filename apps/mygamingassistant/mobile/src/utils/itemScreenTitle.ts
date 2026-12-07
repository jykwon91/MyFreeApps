import type { ItemPageResult } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageResult";
import { ITEM_PAGE_RESULT } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageResultKind";
import { ITEM_MESSAGES } from "../constants/wowItems";

/** The item page's header: the item's name once it is known (a reward item and an unseen Classic item have one too), else "Item". */
export function itemScreenTitle(result: ItemPageResult | null): string {
  switch (result?.kind) {
    case ITEM_PAGE_RESULT.found:
      return result.page.item.name;
    case ITEM_PAGE_RESULT.other:
      return result.item.name;
    case ITEM_PAGE_RESULT.unseen:
      return result.name;
    default:
      return ITEM_MESSAGES.itemTitle;
  }
}
