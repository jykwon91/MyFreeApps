import { REPUTATION_PROFESSIONS } from "@/games/wow-forever/data/reputation/reputationConfig";
import type { CraftingProfession } from "@/games/wow-forever/types/crafting";

/** A saved profession list; names no picker option has (renamed, or an old value) are dropped. */
export function parseStoredProfessions(raw: unknown): CraftingProfession[] | null {
  if (!Array.isArray(raw)) return null;
  return REPUTATION_PROFESSIONS.filter((p) => raw.includes(p));
}
