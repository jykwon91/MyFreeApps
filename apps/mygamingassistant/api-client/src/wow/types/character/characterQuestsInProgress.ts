import type { CharacterQuest } from "./characterQuest";

/** The quest log as of the last log out (`GET /wow/characters/{slug}/quests/in-progress`). */
export interface CharacterQuestsInProgress {
  quests: CharacterQuest[];
}
