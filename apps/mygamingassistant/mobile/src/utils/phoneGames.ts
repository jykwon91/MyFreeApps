import { WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import type { Game } from "@mygamingassistant/api-client/types/game";
import { isLineupGame } from "@mygamingassistant/api-client/utils/isLineupGame";

/** The games the app has screens for: those with maps, and WoW Forever. Another companion game has none yet. */
export function phoneGames(games: readonly Game[]): Game[] {
  return games.filter((game) => isLineupGame(game) || game.slug === WOW_FOREVER_SLUG);
}
