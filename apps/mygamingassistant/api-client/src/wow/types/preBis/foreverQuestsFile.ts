/** The raw shape of `data/preBis/foreverQuests.json` (backend/scripts/wow_prebis). */
export interface ForeverQuestsFile {
  source: string;
  build: string;
  /** Quest id -> the item ids Blizzard's Game Data API lists as its rewards. */
  quests: Record<string, readonly number[]>;
  /** Classic quest ids the API has no quest for. */
  notListed: readonly number[];
}
