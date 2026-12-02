import type { Game } from "@mygamingassistant/api-client/types/game";
import { isLineupGame } from "@mygamingassistant/api-client/utils/isLineupGame";

/** Companion games have no phone screens yet, so the phone lists only games with maps. */
export function phoneGames(games: readonly Game[]): Game[] {
  return games.filter(isLineupGame);
}
