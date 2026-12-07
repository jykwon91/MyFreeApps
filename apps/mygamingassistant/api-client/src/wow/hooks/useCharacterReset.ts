import { useCallback } from "react";
import { usePlayerOverrides, usePlayerSettings } from "./usePlayerSettings";
import { useSelectedCharacter } from "./useSelectedCharacter";
import { playerSettingsFromCharacter } from "../lib/character/characterPlayerSettings";
import { selectCharacter } from "../lib/character/selectCharacter";
import type { CharacterDefaultState } from "../types/character/characterDefaultState";

/**
 * The selected character's faction / class / level as the page default. Null with no character
 * selected; `overridden` once the player typed one of them over the character's own. `reset` waits for Blizzard to answer.
 */
export function useCharacterReset(): CharacterDefaultState | null {
  const { slug, name, character } = useSelectedCharacter();
  const [, update] = usePlayerSettings();
  const overrides = usePlayerOverrides();
  const wanted = character ? playerSettingsFromCharacter(character) : null;
  const reset = useCallback(() => {
    if (wanted) selectCharacter(wanted, update);
  }, [wanted, update]);
  if (!slug || !name) return null;
  return { characterName: name, overridden: overrides.length > 0, reset: wanted ? reset : null };
}
