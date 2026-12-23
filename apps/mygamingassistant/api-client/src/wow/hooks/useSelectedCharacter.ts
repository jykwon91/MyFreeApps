import { skipToken } from "@reduxjs/toolkit/query/react";
import { useGetCharacterQuery } from "../api/wowCharacterApi";
import { usePlayerSettings } from "./usePlayerSettings";
import { characterFullName } from "../lib/character/characterFullName";
import { characterNameFromSlug } from "../lib/character/characterSlug";
import type { CharacterResponse } from "../types/character/characterResponse";

/** Blizzard's data is as of the last log out; ask again this often while the site is open. */
export const CHARACTER_REFRESH_MS = 5 * 60 * 1000;

export interface SelectedCharacter {
  slug: string | null;
  /** "Test Character"; null with no character selected. */
  name: string | null;
  /** Undefined until Blizzard answers (or when it can't). */
  character: CharacterResponse | undefined;
  /** True until Blizzard has answered the first time (or failed); false with no character selected. */
  isLoading: boolean;
}

/** The character "Use for MGA's pages" selected, read from Blizzard (RTK's cache is shared by every caller). */
export function useSelectedCharacter(): SelectedCharacter {
  const [{ characterSlug }] = usePlayerSettings();
  const { data, isLoading } = useGetCharacterQuery(characterSlug ?? skipToken, {
    pollingInterval: CHARACTER_REFRESH_MS,
    skipPollingIfUnfocused: true,
  });
  const character = data && data.slug === characterSlug ? data : undefined;
  let name: string | null = null;
  if (character) name = characterFullName(character);
  else if (characterSlug) name = characterNameFromSlug(characterSlug);
  return { slug: characterSlug, name, character, isLoading };
}
