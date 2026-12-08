import { COMPANION_GAMES, WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import { LINEUP_TAGLINE } from "@mygamingassistant/api-client/constants/lineupTagline";
import type { Game } from "@mygamingassistant/api-client/types/game";
import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { isLineupGame } from "@mygamingassistant/api-client/utils/isLineupGame";
import { PHONE_TAGLINE_MORE, PHONE_TAGLINE_PAGES, PHONE_WOW_PAGES } from "../constants/wowMenu";
import { builtWowSections } from "./wowMenu";

/** The titles, joined, with "& more" after them when the phone has pages beyond them. */
export function titlesTagline(titles: readonly string[], hasMore: boolean): string {
  return [titles.join(", "), hasMore ? PHONE_TAGLINE_MORE : ""].filter(Boolean).join(" ");
}

/** WoW Forever's line: the core pages the phone has, in their fixed order, then "& more" if it has others. */
export function wowTagline(built: ReadonlySet<GameFeature["path"]> = PHONE_WOW_PAGES): string {
  const { features } = COMPANION_GAMES[WOW_FOREVER_SLUG];
  const titles = PHONE_TAGLINE_PAGES.filter((path) => built.has(path)).flatMap((path) => features.find((feature) => feature.path === path)?.title ?? []);
  const builtCount = builtWowSections(built).reduce((total, section) => total + section.features.length, 0);
  return titlesTagline(titles, builtCount > titles.length);
}

/** The line under a game's name on the Games tab: what the app has for it. A game it has no screens for gets none. */
export function phoneGameTagline(game: Pick<Game, "slug" | "kind">): string {
  if (game.slug === WOW_FOREVER_SLUG) return wowTagline();
  return isLineupGame(game) ? LINEUP_TAGLINE : "";
}
