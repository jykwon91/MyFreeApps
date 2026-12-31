import {
  APP_ROUTE,
  FOCUS_CAPTURE,
  FOCUS_PARAM,
  FOCUS_SEARCH,
  LINK_ID_PATTERN,
  LINK_NAME_MAX_LENGTH,
  LINK_PARAM,
  LINK_ROUTE,
  LINK_SCHEME,
  LINK_SEARCH_ON,
  NAME_ROUTE_PARAM,
} from "../constants/widgetLinks";

// Not the URL class: React Native's has no working searchParams.
const LINK = new RegExp(`^${LINK_SCHEME}:(?://)?/*([^?#]*)(?:\\?([^#]*))?(?:#.*)?$`, "i");
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;

function decode(value: string): string | null {
  try {
    return decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    return null;
  }
}

function queryOf(raw: string | undefined): Map<string, string> {
  const query = new Map<string, string>();
  for (const pair of (raw ?? "").split("&")) {
    const [rawKey = "", rawValue = ""] = pair.split("=");
    const key = decode(rawKey);
    const value = decode(rawValue);
    if (key !== null && value !== null && !query.has(key)) query.set(key, value);
  }
  return query;
}

function withParams(route: string, params: Record<string, string>): string {
  const pairs = Object.entries(params).map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return pairs.length === 0 ? route : `${route}?${pairs.join("&")}`;
}

function listsRoute(query: Map<string, string>): string {
  if (query.get(LINK_PARAM.search) === LINK_SEARCH_ON) return withParams(APP_ROUTE.lists, { [FOCUS_PARAM]: FOCUS_SEARCH });
  const id = query.get(LINK_PARAM.list);
  if (id !== undefined && LINK_ID_PATTERN.test(id)) return withParams(APP_ROUTE.lists, { [LINK_PARAM.list]: id });
  const name = (query.get(LINK_PARAM.name) ?? "").replace(CONTROL_CHARACTERS, "").trim().slice(0, LINK_NAME_MAX_LENGTH);
  return name === "" ? APP_ROUTE.lists : withParams(APP_ROUTE.lists, { [NAME_ROUTE_PARAM]: name });
}

/**
 * Where a link from outside the app lands (the router's redirectSystemPath). Only the app's own myquicklist://
 * widget links open anything but Capture: capture, lists, lists?list=<id>, lists?name=<name> and lists?search=1.
 * Every other link, route or malformed string (delete-account included) lands on Capture, with nothing from it.
 */
export function routeForSystemPath(path: string): string {
  const match = LINK.exec(path.trim());
  if (match === null) return APP_ROUTE.capture;
  const route = (match[1] ?? "").replace(/\/+$/, "").toLowerCase();
  if (route === LINK_ROUTE.capture) return withParams(APP_ROUTE.capture, { [FOCUS_PARAM]: FOCUS_CAPTURE });
  if (route === LINK_ROUTE.lists) return listsRoute(queryOf(match[2]));
  return APP_ROUTE.capture;
}
