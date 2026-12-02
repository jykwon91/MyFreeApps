import type { Game } from "@mygamingassistant/api-client/types/game";

/** A package's game for its row: undefined while the games load, null when they failed or don't include it. */
export function packageGame(gameId: string, games: Game[] | undefined, gamesFailed: boolean): Game | null | undefined {
  if (games) return games.find((game) => game.id === gameId) ?? null;
  return gamesFailed ? null : undefined;
}
