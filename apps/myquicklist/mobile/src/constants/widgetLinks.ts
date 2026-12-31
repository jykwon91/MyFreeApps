/**
 * The deep links the Home Screen and Lock Screen widgets and the Control Center control open (targets/widget). A
 * link never carries note text. Every route and query key a widget may use is here; anything else lands on Capture.
 * The Swift in targets/ spells the same URLs, and test_conformance_phone_apps.py holds the two together.
 */
export const LINK_SCHEME = "myquicklist";

export const LINK_ROUTE = {
  capture: "capture",
  lists: "lists",
} as const;

/** Query keys a link may carry on myquicklist://lists. */
export const LINK_PARAM = {
  /** A list's id. */
  list: "list",
  /** A list's name, as typed in the widget's settings (the widget can't know ids). */
  name: "name",
  /** search=1 opens Lists with the search field focused. */
  search: "search",
} as const;
export const LINK_SEARCH_ON = "1";

/** The app routes a link lands on. */
export const APP_ROUTE = {
  capture: "/",
  lists: "/lists",
} as const;

/** Route param on Capture and Lists that says a link wants the cursor in a field; the screen clears it once it has. */
export const FOCUS_PARAM = "focus";
export const FOCUS_CAPTURE = "1";
export const FOCUS_SEARCH = "search";

/** The list name a link asks for, on the Lists route; resolved to an id once the lists load, then cleared. */
export const NAME_ROUTE_PARAM = "name";

/** A longer name than a list can have never matches, so it is cut here instead of travelling in a route. */
export const LINK_NAME_MAX_LENGTH = 100;
/** What an id in a link may be made of (a UUID); anything else is dropped. */
export const LINK_ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/;
