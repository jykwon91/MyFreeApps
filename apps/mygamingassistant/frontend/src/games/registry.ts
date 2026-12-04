import { LINEUP_TAGLINE } from "@mygamingassistant/api-client/constants/lineupTagline";
import type { Game } from "@mygamingassistant/api-client/types/game";
import { getCompanionGame } from "@mygamingassistant/api-client/utils/getCompanionGame";

export function getGameTagline(game: Pick<Game, "slug" | "kind">): string {
  if (game.kind === "companion") return getCompanionGame(game.slug)?.tagline ?? "";
  return LINEUP_TAGLINE;
}
