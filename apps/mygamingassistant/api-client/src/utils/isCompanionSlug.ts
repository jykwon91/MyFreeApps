import { COMPANION_GAMES } from "../constants/companionGames";
import type { Game } from "../types/game";
import { isLineupGame } from "./isLineupGame";

/** True for a companion game's slug, whether or not the games list has loaded: it has no maps to ask for. */
export function isCompanionSlug(slug: string, game: Pick<Game, "kind"> | undefined): boolean {
  return game ? !isLineupGame(game) : Object.keys(COMPANION_GAMES).includes(slug);
}
