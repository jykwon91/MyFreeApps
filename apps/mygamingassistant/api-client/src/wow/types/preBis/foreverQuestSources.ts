import type { QuestSeenFile } from "../quests/questSeenFile";
import type { ForeverQuestsFile } from "./foreverQuestsFile";

/** The Forever sources a Classic quest is checked against, the in-game captures first. */
export interface ForeverQuestSources {
  seen: readonly QuestSeenFile[];
  api: ForeverQuestsFile;
}
