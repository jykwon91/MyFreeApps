import { COMPANION_GAMES } from "@mygamingassistant/api-client/constants/companionGames";
import type { Game } from "@mygamingassistant/api-client/types/game";
import type { WebPath } from "@platform/mobile";
import { LINEUP_TAGLINE } from "../constants/gameBoard";

/**
 * Where a companion game's card goes on the website (its landing page), or null for a game the app opens itself.
 * Mirrors the website's game registry: a companion game the registry doesn't know falls back to its slug.
 */
export function companionLandingPath(game: Pick<Game, "slug" | "kind">): WebPath | null {
  if (game.kind !== "companion") return null;
  return COMPANION_GAMES[game.slug]?.landingPath ?? `/${game.slug}`;
}

export function gameTagline(game: Pick<Game, "slug" | "kind">): string {
  if (game.kind === "companion") return COMPANION_GAMES[game.slug]?.tagline ?? "";
  return LINEUP_TAGLINE;
}
