import { COMPANION_GAMES } from "../constants/companionGames";
import type { CompanionGameEntry } from "../types/companionGameEntry";

export function getCompanionGame(slug: string): CompanionGameEntry | undefined {
  return COMPANION_GAMES[slug];
}
