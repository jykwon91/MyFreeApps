/** The selected character's completed quests as last loaded, kept on the phone so the dungeon pages tick them without a connection. */
export interface SavedCompletedQuests {
  version: number;
  /** The app build that saved it: only that build trusts it. */
  build: string;
  slug: string;
  /** When this answer arrived, in ms. */
  savedAt: number;
  ids: readonly number[];
}
