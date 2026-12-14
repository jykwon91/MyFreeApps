import type { PreBisQuestStep } from "../preBis/preBisQuestStep";
import type { Faction } from "../worldMap";

export interface QuestLeadStep extends PreBisQuestStep {
  side: Faction;
  /** Neither Blizzard nor the Classic data says whose quest it is; `side` is then neutral only so it isn't hidden. */
  sideUnknown: boolean;
  /** Empty = every class. */
  classes: readonly string[];
}
