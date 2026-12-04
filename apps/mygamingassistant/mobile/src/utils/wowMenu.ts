import { COMPANION_GAMES, WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { PHONE_WOW_PAGES } from "../constants/wowMenu";
import type { WowMenuSection } from "../types/WowMenuSection";

/** The registry's headings and pages, in its order, keeping only the pages in `built`. A heading with none is left out. */
export function builtWowSections(built: ReadonlySet<GameFeature["path"]> = PHONE_WOW_PAGES): WowMenuSection[] {
  const { categories, features } = COMPANION_GAMES[WOW_FOREVER_SLUG];
  return categories
    .map((category) => ({ category, features: features.filter((feature) => feature.category === category.id && built.has(feature.path)) }))
    .filter((section) => section.features.length > 0);
}

/** True while the website has a WoW page the phone doesn't. */
export function hasUnbuiltWowPages(built: ReadonlySet<GameFeature["path"]> = PHONE_WOW_PAGES): boolean {
  return COMPANION_GAMES[WOW_FOREVER_SLUG].features.some((feature) => !built.has(feature.path));
}
