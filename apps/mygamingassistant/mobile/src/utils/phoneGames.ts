import { COMPANION_GAMES } from "@mygamingassistant/api-client/constants/companionGames";
import type { Game } from "@mygamingassistant/api-client/types/game";

/** Companion games are static website pages with no phone screens yet, so the phone lists only games with maps. */
export function phoneGames(games: readonly Game[]): Game[] {
  return games.filter((game) => game.kind !== "companion");
}

/** True for a companion game's slug, whether or not the games list has loaded: it has no maps to ask for. */
export function isCompanionSlug(slug: string, game: Pick<Game, "kind"> | undefined): boolean {
  return game ? game.kind === "companion" : slug in COMPANION_GAMES;
}
