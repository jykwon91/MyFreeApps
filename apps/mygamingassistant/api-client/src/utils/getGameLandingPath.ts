import type { Game } from "../types/game";
import { getCompanionGame } from "./getCompanionGame";

/** Where a game's card on the games list links to. */
export function getGameLandingPath(game: Pick<Game, "slug" | "kind">): string {
  const companion = getCompanionGame(game.slug);
  if (game.kind === "companion" && companion) return companion.landingPath;
  return `/${game.slug}`;
}
