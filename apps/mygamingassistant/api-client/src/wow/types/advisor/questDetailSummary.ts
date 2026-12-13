import type { PreBisQuestStep } from "../preBis/preBisQuestStep";

/** What the checks need from a quest in the log. */
export interface QuestDetailSummary {
  /** Item ids it asks you to collect. */
  needs: readonly number[];
  /** Its goals and turn-in; null when our data doesn't have the quest. */
  step: PreBisQuestStep | null;
}
