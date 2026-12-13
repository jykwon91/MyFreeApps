import type { PreBisQuestStep } from "../preBis/preBisQuestStep";
import type { Faction } from "../worldMap";

export interface QuestLeadStep extends PreBisQuestStep {
  side: Faction;
  /** Empty = every class. */
  classes: readonly string[];
}
