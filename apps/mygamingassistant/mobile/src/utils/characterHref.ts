import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import type { Href } from "expo-router";

/** One character's sheet. */
export function characterHref(slug: string): Href {
  return `${CHARACTER_PAGE_PATH}/${encodeURIComponent(slug)}` as Href;
}
