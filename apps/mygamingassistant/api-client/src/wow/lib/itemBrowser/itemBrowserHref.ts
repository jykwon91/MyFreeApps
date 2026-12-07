import { ITEM_PAGE_PATH } from "../../data/itemPages/itemPageConfig";
import { ITEM_BROWSER_PARAM } from "../../data/itemBrowser/itemBrowserConfig";

/** The item browser, searching for `query` (left out when it is blank): `/wow-forever/items?q=Lionheart%20Helm`. */
export function itemBrowserHref(query: string): string {
  const words = query.trim();
  return words ? `${ITEM_PAGE_PATH}?${ITEM_BROWSER_PARAM.query}=${encodeURIComponent(words)}` : ITEM_PAGE_PATH;
}
