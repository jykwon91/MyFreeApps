import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";

/** The selected character's sheet as last loaded, kept on the phone so it opens without a connection. */
export interface SavedCharacterSheet {
  version: number;
  /** The app build that saved it: another build may read a sheet differently, so a different one is nothing. */
  build: string;
  slug: string;
  /** When this content first arrived, in ms. */
  savedAt: number;
  character: CharacterResponse;
}
