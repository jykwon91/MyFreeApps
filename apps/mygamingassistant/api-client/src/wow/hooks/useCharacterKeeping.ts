import { useCallback } from "react";
import { stopUsingCharacter } from "../lib/character/stopUsingCharacter";
import { usePlayerSettings } from "./usePlayerSettings";
import { useRecentCharacters } from "./useRecentCharacters";

export interface CharacterKeeping {
  /** MGA's pages use this character. */
  isInUse: boolean;
  /** Its name is among those looked up before. */
  isRemembered: boolean;
  stopUsing: () => void;
  /** Takes the name off the looked-up list. */
  forget: () => void;
  /** Puts a forgotten name back on it. */
  remember: () => void;
}

/** What the player can stop keeping about one character: using it for MGA's pages, and having its name remembered. */
export function useCharacterKeeping(slug: string): CharacterKeeping {
  const [{ characterSlug }, update] = usePlayerSettings();
  const [recent, remember, forget] = useRecentCharacters();
  const stopUsing = useCallback(() => stopUsingCharacter(update), [update]);
  return {
    isInUse: characterSlug === slug,
    isRemembered: recent.includes(slug),
    stopUsing,
    forget: () => forget(slug),
    remember: () => remember(slug),
  };
}
