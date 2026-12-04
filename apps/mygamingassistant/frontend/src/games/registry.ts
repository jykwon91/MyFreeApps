import type { Game } from "@mygamingassistant/api-client/types/game";
import { getCompanionGame } from "@mygamingassistant/api-client/utils/getCompanionGame";

const LINEUP_TAGLINE = "Utility lineups by map";

export function getGameTagline(game: Pick<Game, "slug" | "kind">): string {
  if (game.kind === "companion") return getCompanionGame(game.slug)?.tagline ?? "";
  return LINEUP_TAGLINE;
}
