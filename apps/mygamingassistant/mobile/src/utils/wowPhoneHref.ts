import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import type { Href } from "expo-router";
import { PHONE_WOW_DETAIL_PAGES, PHONE_WOW_PAGES, PHONE_WOW_SUBPAGES } from "../constants/wowMenu";
import { isUnbuiltWowHref } from "./isUnbuiltWowHref";

/**
 * Where a website path opens in the app: itself (less any `#anchor`, which the app's screens don't have) when the app has that page (or it is one entry of a page that has
 * entries) and has that part of it, else null. Anything linking between WoW pages asks here, so no link leads to a page that isn't built.
 */
export function wowPhoneHref(href: string): Href | null {
  const [target, fragment = ""] = href.split("#");
  const [pathPart, query = ""] = target.split("?");
  const path = pathPart as GameFeature["path"];
  if (isUnbuiltWowHref(path, query, fragment)) return null;
  if (PHONE_WOW_PAGES.has(path) || PHONE_WOW_SUBPAGES.has(path)) return target as Href;
  const slash = path.lastIndexOf("/");
  const isEntry = slash < path.length - 1 && PHONE_WOW_DETAIL_PAGES.has(path.slice(0, slash) as GameFeature["path"]);
  return isEntry ? (target as Href) : null;
}
