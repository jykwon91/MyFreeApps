import type { CategoryStatus } from "@myquicklist/api-client/types/entry/category-status";

/** What the stub's categorizer does with a pending note, after `afterReads` more GET /entries (1 by default). */
export interface SortOutcome {
  status: CategoryStatus;
  listId?: string;
  error?: string;
  suggestedListId?: string;
  afterReads?: number;
}
