import { COMPANION_GAMES } from "@mygamingassistant/api-client/constants/companionGames";
import type { CompanionGameEntry } from "@mygamingassistant/api-client/types/companionGameEntry";
import type { Game } from "@mygamingassistant/api-client/types/game";

const LINEUP_TAGLINE = "Utility lineups by map";

export function getCompanionGame(slug: string): CompanionGameEntry | undefined {
  return COMPANION_GAMES[slug];
}

/** Where a game's card on the home grid links to. */
export function getGameLandingPath(game: Pick<Game, "slug" | "kind">): string {
  const companion = getCompanionGame(game.slug);
  if (game.kind === "companion" && companion) return companion.landingPath;
  return `/${game.slug}`;
}

export function getGameTagline(game: Pick<Game, "slug" | "kind">): string {
  if (game.kind === "companion") return getCompanionGame(game.slug)?.tagline ?? "";
  return LINEUP_TAGLINE;
}
