import type { CharacterUse } from "../../types/character/characterUse";

/** A character is in use once it is the selected one (by slug, not by values that happen to match). */
export function characterUse(isInUse: boolean, hasOverrides: boolean): CharacterUse {
  if (!isInUse) return "unused";
  return hasOverrides ? "changed" : "used";
}
