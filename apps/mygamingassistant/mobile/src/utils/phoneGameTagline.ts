import type { Game } from "@mygamingassistant/api-client/types/game";
import { isLineupGame } from "@mygamingassistant/api-client/utils/isLineupGame";
import { LINEUP_TAGLINE } from "../constants/gameBoard";
import { PHONE_TAGLINE_MORE, PHONE_TAGLINE_TITLES } from "../constants/wowMenu";
import { builtWowSections } from "./wowMenu";

/** The first titles, joined, with "& more" when there are more than fit. */
export function titlesTagline(titles: readonly string[]): string {
  const named = titles.slice(0, PHONE_TAGLINE_TITLES).join(", ");
  return titles.length > PHONE_TAGLINE_TITLES ? `${named} ${PHONE_TAGLINE_MORE}` : named;
}

/** The line under a game's name on the Games tab: what the app has for it. */
export function phoneGameTagline(game: Pick<Game, "kind">): string {
  if (isLineupGame(game)) return LINEUP_TAGLINE;
  return titlesTagline(builtWowSections().flatMap((section) => section.features.map((feature) => feature.title)));
}
