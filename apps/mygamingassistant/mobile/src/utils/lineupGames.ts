import type { Game } from "@mygamingassistant/api-client/types/game";
import { isLineupGame } from "@mygamingassistant/api-client/utils/isLineupGame";

/** The server's games that have maps. Of the companion games the app has only WoW Forever, which is bundled with it. */
export function lineupGames(games: readonly Game[]): Game[] {
  return games.filter(isLineupGame);
}
