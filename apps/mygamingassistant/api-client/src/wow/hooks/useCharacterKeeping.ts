import { characterUse } from "../lib/character/characterUse";
import type { CharacterUse } from "../types/character/characterUse";
import { stopUsingSelectedCharacter, usePlayerOverrides, usePlayerSettings } from "./usePlayerSettings";
import { useRecentCharacters } from "./useRecentCharacters";

export interface CharacterKeeping {
  use: CharacterUse;
  /** MGA's pages use this character. */
  isInUse: boolean;
  /** Its name is on the looked-up list and nothing uses it: a name in use is stopped first. */
  canForget: boolean;
  /** Stops using it; what it returns selects it again, typed-over values and all. */
  stopUsing: () => () => void;
  /** Takes the name off the looked-up list; what it returns puts it back where it was. */
  forget: () => () => void;
}

/** What the player can stop keeping about one character: using it for MGA's pages, and having its name remembered. */
export function useCharacterKeeping(slug: string): CharacterKeeping {
  const [{ characterSlug }] = usePlayerSettings();
  const overrides = usePlayerOverrides();
  const [recent, , forget] = useRecentCharacters();
  const isInUse = characterSlug === slug;
  return {
    use: characterUse(isInUse, overrides.length > 0),
    isInUse,
    canForget: recent.includes(slug) && !isInUse,
    stopUsing: stopUsingSelectedCharacter,
    forget: () => forget(slug),
  };
}
