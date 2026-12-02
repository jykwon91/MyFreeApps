import type { Game } from "../types/game";

/** Companion games (WoW Forever) have no maps or lineups. */
export function isLineupGame(game: Pick<Game, "kind">): boolean {
  return game.kind !== "companion";
}
