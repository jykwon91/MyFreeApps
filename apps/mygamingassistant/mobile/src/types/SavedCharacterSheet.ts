import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";

/** The selected character's sheet as last loaded, kept on the phone so it opens without a connection. */
export interface SavedCharacterSheet {
  version: number;
  slug: string;
  /** When it was saved, in ms. */
  savedAt: number;
  character: CharacterResponse;
}
