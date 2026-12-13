/** What the checks need from a quest in the log. */
export interface QuestDetailSummary {
  /** Item ids it asks you to collect. */
  needs: readonly number[];
}
