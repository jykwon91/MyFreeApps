import { useEffect } from "react";
import { followCharacterSettings } from "./usePlayerSettings";
import { useSelectedCharacter } from "./useSelectedCharacter";
import { playerSettingsFromCharacter } from "../lib/character/characterPlayerSettings";

/**
 * Keeps the saved faction / class / level on the selected character's current ones (it levels up, Blizzard
 * refreshes), except for what the player typed over. Mounted once, in the app layout.
 */
export function useFollowSelectedCharacter(): void {
  const { character } = useSelectedCharacter();
  useEffect(() => {
    const wanted = character ? playerSettingsFromCharacter(character) : null;
    if (wanted) followCharacterSettings(wanted);
  }, [character]);
}
