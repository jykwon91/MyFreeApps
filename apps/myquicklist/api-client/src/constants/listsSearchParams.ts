/**
 * The Lists screen's params, the same on web and phone: ?list=<id>&q=<text>.
 * On the web, changing list adds a history entry and typing replaces it; on
 * the phone both replace, so Back leaves the tab.
 */
export const LIST_PARAM = "list";
export const SEARCH_PARAM = "q";

export const SEARCH_DEBOUNCE_MS = 300;
